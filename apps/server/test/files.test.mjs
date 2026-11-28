import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth/password.ts'
import { configSchema } from '../src/config/schema.ts'
import {
  SEARCH_RESULT_LIMIT,
  VISITOR_SEARCH_LIMIT,
  VISITOR_SEARCH_WINDOW_MS,
} from '../src/routes/files.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)

let base = ''
let now = 1_700_000_000_000

/**
 * 按测试目录创建应用。public 根目录公开，private 根目录私有，全局排除 `.git/`。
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
 * 登录并返回会话 cookie。
 *
 * @param {import('fastify').FastifyInstance} app
 */
async function loginCookie(app) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/session',
    payload: { username: 'admin', password: PASSWORD, isPersistent: false },
  })
  return String(response.headers['set-cookie']).split(';')[0]
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'la-manager-files-'))
  await mkdir(join(base, 'public', 'docs', 'nested'), { recursive: true })
  await mkdir(join(base, 'public', '.git'))
  await mkdir(join(base, 'private'))
  await writeFile(join(base, 'public', 'docs', 'Report.TXT'), 'report')
  await writeFile(join(base, 'public', 'docs', 'nested', 'report-2.txt'), '')
  await writeFile(join(base, 'public', '.git', 'report-config'), '')
  await writeFile(join(base, 'private', 'report-secret.txt'), '')
  // 指回根目录的链接让目录树成环。
  await symlink(join(base, 'public'), join(base, 'public', 'docs', 'loop'))
})

after(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('根目录列表', () => {
  test('访客只看到公开根目录，管理员看到全部', async () => {
    const app = await buildApp()
    const visitor = await app.inject('/api/roots')
    assert.deepEqual(visitor.json().roots, [{ name: 'public', isPublic: true }])
    const admin = await app.inject({
      url: '/api/roots',
      headers: { cookie: await loginCookie(app) },
    })
    assert.deepEqual(
      admin.json().roots.map((root) => root.name),
      ['public', 'private'],
    )
  })
})

describe('列目录', () => {
  test('不返回被排除的条目', async () => {
    const response = await (await buildApp()).inject('/api/roots/public/entries')
    assert.deepEqual(
      response.json().entries.map((entry) => entry.name),
      ['docs'],
    )
  })

  test('被排除的路径、私有根目录和不存在的路径对访客都返回相同的 404', async () => {
    const app = await buildApp()
    const responses = await Promise.all(
      [
        '/api/roots/public/entries?path=.git',
        '/api/roots/private/entries',
        '/api/roots/public/entries?path=missing',
      ].map((url) => app.inject(url)),
    )
    for (const response of responses) {
      assert.equal(response.statusCode, 404)
      assert.deepEqual(response.json(), { code: 'NOT_FOUND' })
    }
  })

  test('管理员访问被排除的路径同样返回 404', async () => {
    const app = await buildApp()
    const response = await app.inject({
      url: '/api/roots/public/entries?path=.git',
      headers: { cookie: await loginCookie(app) },
    })
    assert.equal(response.statusCode, 404)
  })

  test('路径含 .. 时返回 400，路径是文件时返回 NOT_A_DIRECTORY', async () => {
    const app = await buildApp()
    const traversal = await app.inject('/api/roots/public/entries?path=docs/../..')
    assert.equal(traversal.json().code, 'INVALID_REQUEST')
    const file = await app.inject('/api/roots/public/entries?path=docs/Report.TXT')
    assert.equal(file.json().code, 'NOT_A_DIRECTORY')
  })

  test('响应默认带 X-Robots-Tag: noindex', async () => {
    const response = await (await buildApp()).inject('/api/roots/public/entries')
    assert.equal(response.headers['x-robots-tag'], 'noindex')
  })

  test('visitor.allowIndexing 开启时不带 X-Robots-Tag', async () => {
    const response = await (await buildApp({ allowIndexing: true })).inject('/api/roots')
    assert.equal(response.headers['x-robots-tag'], undefined)
  })

  test('robots.txt 默认禁止爬虫抓取', async () => {
    const response = await (await buildApp()).inject('/robots.txt')
    assert.equal(response.statusCode, 200)
    assert.match(String(response.headers['content-type']), /^text\/plain/)
    assert.equal(response.body, 'User-agent: *\nDisallow: /\n')
  })

  test('visitor.allowIndexing 开启时 robots.txt 只禁止 /api/ 和 /dl/', async () => {
    const response = await (await buildApp({ allowIndexing: true })).inject('/robots.txt')
    assert.equal(response.statusCode, 200)
    assert.match(String(response.headers['content-type']), /^text\/plain/)
    assert.equal(response.body, 'User-agent: *\nDisallow: /api/\nDisallow: /dl/\n')
  })
})

describe('搜索', () => {
  test('按文件名不区分大小写匹配子文件夹，跳过被排除的内容，目录成环时也能结束', async () => {
    const app = await buildApp()
    const response = await app.inject({
      url: '/api/roots/public/search?query=REPORT',
      headers: { cookie: await loginCookie(app) },
    })
    assert.deepEqual(
      response
        .json()
        .results.map((result) => result.path)
        .sort(),
      ['docs/Report.TXT', 'docs/nested/report-2.txt'],
    )
    assert.equal(response.json().isTruncated, false)
  })

  test('结果超过上限时只返回上限数量并标记 isTruncated', async () => {
    const directory = join(base, 'public', 'many')
    await mkdir(directory)
    try {
      for (let index = 0; index <= SEARCH_RESULT_LIMIT; index += 1) {
        await writeFile(join(directory, `item-${index}`), '')
      }
      const app = await buildApp()
      const response = await app.inject({
        url: '/api/roots/public/search?path=many&query=item',
        headers: { cookie: await loginCookie(app) },
      })
      assert.equal(response.json().results.length, SEARCH_RESULT_LIMIT)
      assert.equal(response.json().isTruncated, true)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  test('visitor.allowSearch 关闭时访客搜索返回 401', async () => {
    const response = await (await buildApp()).inject('/api/roots/public/search?query=report')
    assert.equal(response.statusCode, 401)
  })

  test('访客只能搜索公开根目录', async () => {
    const app = await buildApp({ allowSearch: true })
    const response = await app.inject('/api/roots/private/search?query=report')
    assert.equal(response.statusCode, 404)
  })

  test('访客搜索按 IP 限频，其他 IP 不受影响', async () => {
    const app = await buildApp({ allowSearch: true })
    const search = (remoteAddress) =>
      app.inject({ url: '/api/roots/public/search?query=report', remoteAddress })
    for (let index = 0; index < VISITOR_SEARCH_LIMIT; index += 1) {
      assert.equal((await search('203.0.113.1')).statusCode, 200)
    }
    const limited = await search('203.0.113.1')
    assert.equal(limited.statusCode, 429)
    assert.equal(limited.json().code, 'RATE_LIMITED')
    assert.equal(limited.headers['retry-after'], String(VISITOR_SEARCH_WINDOW_MS / 1000))
    assert.equal((await search('203.0.113.2')).statusCode, 200)
    now += VISITOR_SEARCH_WINDOW_MS
    assert.equal((await search('203.0.113.1')).statusCode, 200)
  })
})
