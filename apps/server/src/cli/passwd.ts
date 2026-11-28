import { createInterface } from 'node:readline'
import { hashPassword } from '../auth/password.ts'
import { loadConfig, readConfigText } from '../config/load-config.ts'
import { replacePasswordHash, writeConfigText } from '../config/password-hash.ts'

const CTRL_C = '\u0003'
const CTRL_D = '\u0004'
const BACKSPACE = new Set(['\u007f', '\b'])

type CliLocale = 'en' | 'zh' | 'ja'

interface PasswdMessages {
  readonly promptNew: string
  readonly promptConfirm: string
  readonly canceled: string
  readonly mismatch: string
  readonly empty: string
  readonly updated: (configPath: string) => string
}

const PASSWD_MESSAGES: Readonly<Record<CliLocale, PasswdMessages>> = {
  en: {
    promptNew: 'New password: ',
    promptConfirm: 'Confirm password: ',
    canceled: 'Canceled',
    mismatch: 'Passwords do not match',
    empty: 'Password cannot be empty',
    updated: (configPath) =>
      `Updated password in ${configPath}. Restart the service to apply; existing login sessions are invalidated.`,
  },
  zh: {
    promptNew: '新密码：',
    promptConfirm: '再输入一次：',
    canceled: '已取消',
    mismatch: '两次输入的密码不一致',
    empty: '密码不能为空',
    updated: (configPath) =>
      `已更新 ${configPath} 里的密码。重启服务后生效，已有的登录会话随之失效。`,
  },
  ja: {
    promptNew: '新しいパスワード：',
    promptConfirm: 'もう一度入力：',
    canceled: 'キャンセルしました',
    mismatch: 'パスワードが一致しません',
    empty: 'パスワードは空にできません',
    updated: (configPath) =>
      `${configPath} のパスワードを更新しました。反映するにはサービスを再起動してください。既存のログインセッションは無効になります。`,
  },
}

// 按系统环境变量解析 CLI 输出语言，默认英语。
function detectCliLocale(): CliLocale {
  const raw = process.env['LC_ALL'] || process.env['LC_MESSAGES'] || process.env['LANG'] || ''
  if (/^zh(?:$|[_.-])/i.test(raw)) {
    return 'zh'
  }
  if (/^ja(?:$|[_.-])/i.test(raw)) {
    return 'ja'
  }
  return 'en'
}

// 从终端读一行，不回显输入。
function readHiddenLine(prompt: string, canceledMessage: string): Promise<string> {
  const { stdin, stdout } = process
  stdout.write(prompt)
  stdin.setRawMode(true)
  stdin.resume()
  stdin.setEncoding('utf8')
  return new Promise((resolve, reject) => {
    let value = ''
    const finish = (error?: Error): void => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
      if (error === undefined) {
        resolve(value)
      } else {
        reject(error)
      }
    }
    const onData = (chunk: string): void => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n' || char === CTRL_D) {
          finish()
          return
        }
        if (char === CTRL_C) {
          finish(new Error(canceledMessage))
          return
        }
        value = BACKSPACE.has(char) ? value.slice(0, -1) : value + char
      }
    }
    stdin.on('data', onData)
  })
}

// 标准输入不是终端时（如管道），读第一行作为密码。
async function readFirstLine(): Promise<string> {
  const lines = createInterface({ input: process.stdin })
  for await (const line of lines) {
    lines.close()
    return line
  }
  return ''
}

async function readNewPassword(messages: PasswdMessages): Promise<string> {
  if (!process.stdin.isTTY) {
    return readFirstLine()
  }
  const password = await readHiddenLine(messages.promptNew, messages.canceled)
  const confirmation = await readHiddenLine(messages.promptConfirm, messages.canceled)
  if (password !== confirmation) {
    throw new Error(messages.mismatch)
  }
  return password
}

/**
 * `la-manager passwd`：读入新密码，把哈希写进配置文件 `[auth]` 表的 passwordHash。
 * 标准输入是终端时不回显、输入两次确认；否则读第一行。
 *
 * @returns 进程退出码：0 成功，1 失败（原因已写到标准错误）。
 */
export async function runPasswd(configPath: string): Promise<number> {
  const messages = PASSWD_MESSAGES[detectCliLocale()]
  try {
    // 先按完整结构校验一遍，配置本身有错时不改文件。
    await loadConfig(configPath)
    const password = await readNewPassword(messages)
    if (password === '') {
      throw new Error(messages.empty)
    }
    const text = replacePasswordHash(await readConfigText(configPath), await hashPassword(password))
    await writeConfigText(configPath, text)
    console.log(messages.updated(configPath))
    return 0
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return 1
  }
}
