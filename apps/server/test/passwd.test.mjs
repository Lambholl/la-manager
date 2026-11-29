import assert from 'node:assert/strict'
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from '../src/auth/password.ts'
import { replacePasswordHash, writeConfigText } from '../src/config/password-hash.ts'

const HASH = 'scrypt:65536:8:1:c2FsdA:aGFzaA'

test('替换 [auth] 表里已有的 passwordHash，保留注释和其他表', () => {
  const text = [
    '# 注释',
    '[server]',
    'passwordHash = "不属于 auth"',
    '',
    '[auth]',
    'username = "admin"',
    '# 由 passwd 写入',
    'passwordHash = ""',
    '',
    '[[roots]]',
    'name = "files"',
    '',
  ].join('\n')
  const expected = text.replace('passwordHash = ""', `passwordHash = "${HASH}"`)
  assert.equal(replacePasswordHash(text, HASH), expected)
})

test('[auth] 表里没有 passwordHash 时插在表头之后', () => {
  const text = '[auth]\nusername = "admin"\n'
  assert.equal(
    replacePasswordHash(text, HASH),
    `[auth]\npasswordHash = "${HASH}"\nusername = "admin"\n`,
  )
})

test('没有 [auth] 表时报错', () => {
  assert.throws(() => replacePasswordHash('[server]\n', HASH), { name: 'ConfigError' })
})

test(
  '写入配置文件时保留原文件权限',
  { skip: process.platform === 'win32' && 'Windows 没有 Unix 权限位' },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'la-manager-passwd-'))
    try {
      const path = join(directory, 'config.toml')
      await writeFile(path, 'old')
      await chmod(path, 0o640)
      await writeConfigText(path, 'new')
      assert.equal(await readFile(path, 'utf8'), 'new')
      assert.equal((await stat(path)).mode & 0o777, 0o640)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  },
)

test('密码哈希只匹配原密码', async () => {
  const hash = await hashPassword('secret')
  assert.equal(await verifyPassword('secret', hash), true)
  assert.equal(await verifyPassword('Secret', hash), false)
  assert.equal(await verifyPassword('secret', ''), false)
})
