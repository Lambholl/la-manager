import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { promisify } from 'node:util'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth/password.ts'
import { configSchema } from '../src/config/schema.ts'
import { VISITOR_ARCHIVE_LIMIT, VISITOR_ARCHIVE_WINDOW_MS } from '../src/routes/archive.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const run = promisify(execFile)
const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)
// 用 Python 的 zipfile 作为独立的 zip 实现读出归档，并校验每一项的 CRC。
const READ_ZIP_SCRIPT = `
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as archive:
    print(json.dumps({
        "bad": archive.testzip(),
        "entries": {info.filename: archive.read(info).decode("utf-8") for info in archive.infolist()},
    }))
`
const IS_PYTHON_AVAILABLE = await run('python3', ['--version']).then(
  () => true,
  () => false,
)
const PYTHON_SKIP = IS_PYTHON_AVAILABLE ? false : '没有 python3'

let base = ''
let now = 1_700_000_000_000

/**
 * 按测试目录创建应用：public 根目录公开，private 根目录私有，全局排除 `.git/`。
 *
 * @param {Record<string, unknown>} [visitor] 配置的 visitor 表。
 */
async function buildApp(visitor = {}) {
  const config = configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(base, 'data') },
    auth: { username: 'admin', passwordHash: PASSWORD_HASH },
    exclude: ['.git/'],
    visitor,
    roots: [
      { name: 'public', path: join(base, 'public'), isPublic: true },
      { name: 'private', path: join(base, 'private') },
    ],
  })
  return createApp(config, {
    sessionKey: randomBytes(32),
    downloadLinkKey: randomBytes(32),
    sandbox: await Sandbox.create(config),
    clock: () => now,
    isRequestLogEnabled: false,
  })
}

/**
 * 登录，返回以管理员身份发 GET 请求的函数。
 *
 * @param {import('fastify').FastifyInstance} app
 */
async function loginAs(app) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/session',
    payload: { username: 'admin', password: PASSWORD, isPersistent: false },
  })
  const cookie = String(response.headers['set-cookie']).split(';')[0]
  /** @param {string} url */
  return (url) => app.inject({ url, headers: { cookie } })
}

/**
 * 用 READ_ZIP_SCRIPT 读出 zip。
 *
 * @param {Buffer} data
 * @returns {Promise<{ bad: string | null, entries: Record<string, string> }>}
 */
async function readZip(data) {
  const path = join(base, `${randomBytes(4).toString('hex')}.zip`)
  await writeFile(path, data)
  const { stdout } = await run('python3', ['-c', READ_ZIP_SCRIPT, path])
  return JSON.parse(stdout)
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'la-manager-archive-'))
  await mkdir(join(base, 'public', 'docs', 'empty'), { recursive: true })
  await mkdir(join(base, 'public', 'docs', '.git'))
  await mkdir(join(base, 'private'))
  await writeFile(join(base, 'public', 'docs', 'a.txt'), 'alpha')
  await writeFile(join(base, 'public', 'docs', '中文.txt'), '内容')
  await writeFile(join(base, 'public', 'docs', '.git', 'config'), 'secret')
  // Windows 的文件系统里没有 FIFO。
  if (process.platform !== 'win32') {
    await run('mkfifo', [join(base, 'public', 'docs', 'pipe')])
  }
  await writeFile(join(base, 'private', 'x.txt'), 'x')
})

after(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('打包下载', () => {
  test(
    '打包文件夹：内容、空文件夹和 UTF-8 文件名能被标准实现读出，跳过被排除的内容和 FIFO',
    { skip: PYTHON_SKIP },
    async () => {
      const send = await loginAs(await buildApp())
      const response = await send('/api/roots/public/archive?path=docs')
      assert.equal(response.statusCode, 200)
      assert.equal(response.headers['content-type'], 'application/zip')
      assert.match(
        String(response.headers['content-disposition']),
        /^attachment; filename="docs.zip"/,
      )
      const zip = await readZip(response.rawPayload)
      assert.equal(zip.bad, null)
      assert.deepEqual(zip.entries, {
        'docs/': '',
        'docs/a.txt': 'alpha',
        'docs/empty/': '',
        'docs/中文.txt': '内容',
      })
    },
  )

  test('选中多项时只打包这些条目，归档以所在文件夹命名', { skip: PYTHON_SKIP }, async () => {
    const send = await loginAs(await buildApp())
    const response = await send('/api/roots/public/archive?path=docs&names=a.txt&names=empty')
    assert.match(String(response.headers['content-disposition']), /filename="docs.zip"/)
    assert.deepEqual((await readZip(response.rawPayload)).entries, {
      'a.txt': 'alpha',
      'empty/': '',
    })
  })

  test('只选中一项时归档以这一项命名', async () => {
    const send = await loginAs(await buildApp())
    const response = await send('/api/roots/public/archive?path=docs&names=a.txt')
    assert.match(String(response.headers['content-disposition']), /filename="a.txt.zip"/)
  })

  test('选中的条目不存在或被排除时返回 404', async () => {
    const send = await loginAs(await buildApp())
    for (const name of ['missing', '.git']) {
      const response = await send(`/api/roots/public/archive?path=docs&names=${name}`)
      assert.equal(response.statusCode, 404, name)
    }
  })

  test('visitor.allowArchive 关闭时访客返回 401', async () => {
    const response = await (await buildApp()).inject('/api/roots/public/archive?path=docs')
    assert.equal(response.statusCode, 401)
  })

  test('访客只能打包公开根目录', async () => {
    const app = await buildApp({ allowArchive: true })
    assert.equal((await app.inject('/api/roots/public/archive?path=docs')).statusCode, 200)
    assert.equal((await app.inject('/api/roots/private/archive')).statusCode, 404)
  })

  test('访客打包下载按 IP 限频，其他 IP 不受影响', async () => {
    const app = await buildApp({ allowArchive: true })
    const download = (remoteAddress) =>
      app.inject({ url: '/api/roots/public/archive?path=docs&names=a.txt', remoteAddress })
    for (let index = 0; index < VISITOR_ARCHIVE_LIMIT; index += 1) {
      assert.equal((await download('203.0.113.1')).statusCode, 200)
    }
    const limited = await download('203.0.113.1')
    assert.equal(limited.statusCode, 429)
    assert.equal(limited.headers['retry-after'], String(VISITOR_ARCHIVE_WINDOW_MS / 1000))
    assert.equal((await download('203.0.113.2')).statusCode, 200)
    now += VISITOR_ARCHIVE_WINDOW_MS
    assert.equal((await download('203.0.113.1')).statusCode, 200)
  })
})
