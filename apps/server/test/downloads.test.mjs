import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth/password.ts'
import { configSchema } from '../src/config/schema.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)
const CONTENT = '0123456789'
const HOUR_MS = 60 * 60 * 1000

let base = ''
let now = 1_700_000_000_000

/**
 * 按测试目录创建应用：public 公开、private 私有，全局排除 `.git/`。
 *
 * @param {{ config?: Record<string, unknown>, downloadLinkKey?: Buffer, passwordHash?: string }} [options]
 */
async function buildApp({
  config = {},
  downloadLinkKey = randomBytes(32),
  passwordHash = PASSWORD_HASH,
} = {}) {
  const parsed = configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(base, 'data'), trustedProxies: ['10.0.0.1'] },
    auth: { username: 'admin', passwordHash },
    exclude: ['.git/'],
    roots: [
      { name: 'public', path: join(base, 'public'), isPublic: true },
      { name: 'private', path: join(base, 'private') },
    ],
    ...config,
  })
  return createApp(parsed, {
    sessionKey: randomBytes(32),
    downloadLinkKey,
    sandbox: await Sandbox.create(parsed),
    clock: () => now,
    isRequestLogEnabled: false,
  })
}

/**
 * 登录，返回以管理员身份发请求的函数。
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
  const csrfToken = response.json().csrfToken
  /** @param {{ method?: string, url: string, payload?: unknown, headers?: Record<string, string>, remoteAddress?: string }} request */
  return (request) =>
    app.inject({
      ...request,
      headers: { ...request.headers, cookie, 'x-csrf-token': csrfToken },
    })
}

/**
 * 生成下载链接，返回链接里的路径部分。
 *
 * @param {Awaited<ReturnType<typeof loginAs>>} send
 * @param {string} root
 * @param {string[]} paths
 */
async function createLinks(send, root, paths) {
  const response = await send({
    method: 'POST',
    url: '/api/download-links',
    payload: { root, paths },
  })
  return response.json().urls.map((url) => new URL(url).pathname)
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'la-manager-downloads-'))
  await mkdir(join(base, 'public', 'docs', '.git'), { recursive: true })
  await mkdir(join(base, 'private', 'folder', 'nested'), { recursive: true })
  await mkdir(join(base, 'private', 'folder', '.git'))
  await writeFile(join(base, 'public', 'docs', 'file.txt'), CONTENT)
  await writeFile(join(base, 'public', 'docs', '报告 1.txt'), CONTENT)
  await writeFile(join(base, 'public', 'docs', 'page.html'), '<script>alert(1)</script>')
  await writeFile(join(base, 'public', 'docs', '.git', 'config'), 'git')
  await writeFile(join(base, 'private', 'secret.txt'), CONTENT)
  await writeFile(join(base, 'private', 'folder', 'a.txt'), 'a')
  await writeFile(join(base, 'private', 'folder', 'nested', 'b.txt'), 'b')
  await writeFile(join(base, 'private', 'folder', '.git', 'config'), 'git')
})

after(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('直链', () => {
  test('访客下载公开根目录的文件，响应带校验头和安全头', async () => {
    const response = await (await buildApp()).inject('/f/public/docs/file.txt')
    assert.equal(response.statusCode, 200)
    assert.equal(response.body, CONTENT)
    assert.equal(response.headers['content-length'], String(CONTENT.length))
    assert.equal(response.headers['accept-ranges'], 'bytes')
    assert.equal(response.headers['x-content-type-options'], 'nosniff')
    assert.equal(response.headers['content-security-policy'], 'sandbox')
    assert.ok(response.headers.etag)
    assert.ok(response.headers['last-modified'])
    assert.match(String(response.headers['content-disposition']), /^inline;/)
  })

  test('Content-Disposition 同时给出 ASCII 的 filename 和 UTF-8 的 filename*', async () => {
    const response = await (
      await buildApp()
    ).inject(`/f/public/docs/${encodeURIComponent('报告 1.txt')}?download`)
    assert.equal(
      response.headers['content-disposition'],
      `attachment; filename="__ 1.txt"; filename*=UTF-8''%E6%8A%A5%E5%91%8A%201.txt`,
    )
  })

  test('HTML 文件总是以附件返回', async () => {
    const response = await (await buildApp()).inject('/f/public/docs/page.html')
    assert.match(String(response.headers['content-disposition']), /^attachment;/)
  })

  test('访客请求私有根目录或被排除的路径返回 404，管理员能下载私有根目录的文件', async () => {
    const app = await buildApp()
    for (const url of ['/f/private/secret.txt', '/f/public/docs/.git/config', '/f/public/none']) {
      assert.equal((await app.inject(url)).statusCode, 404, url)
    }
    const send = await loginAs(app)
    assert.equal((await send({ url: '/f/private/secret.txt' })).body, CONTENT)
  })

  test('HEAD 只返回响应头', async () => {
    const response = await (
      await buildApp()
    ).inject({ method: 'HEAD', url: '/f/public/docs/file.txt' })
    assert.equal(response.statusCode, 200)
    assert.equal(response.body, '')
    assert.equal(response.headers['content-length'], String(CONTENT.length))
  })
})

describe('Range', () => {
  /** @param {Record<string, string>} headers */
  async function request(headers) {
    return (await buildApp()).inject({ url: '/f/public/docs/file.txt', headers })
  }

  test('单个范围返回 206 和 Content-Range，后缀范围和开放结尾都能处理', async () => {
    const cases = [
      ['bytes=2-4', '234', 'bytes 2-4/10'],
      ['bytes=-3', '789', 'bytes 7-9/10'],
      ['bytes=7-', '789', 'bytes 7-9/10'],
      ['bytes=8-100', '89', 'bytes 8-9/10'],
    ]
    for (const [range, body, contentRange] of cases) {
      const response = await request({ range })
      assert.equal(response.statusCode, 206, range)
      assert.equal(response.body, body, range)
      assert.equal(response.headers['content-range'], contentRange, range)
      assert.equal(response.headers['content-length'], String(body.length), range)
    }
  })

  test('起点超出文件时返回 416 和 bytes */大小', async () => {
    const response = await request({ range: 'bytes=10-' })
    assert.equal(response.statusCode, 416)
    assert.equal(response.headers['content-range'], 'bytes */10')
  })

  test('写法不对或含多个范围时返回完整文件', async () => {
    for (const range of ['bytes=5-2', 'bytes=0-1,4-5', 'items=0-1']) {
      const response = await request({ range })
      assert.equal(response.statusCode, 200, range)
      assert.equal(response.body, CONTENT, range)
    }
  })

  test('If-Range 与 ETag 或 Last-Modified 相同时按范围返回，不同或为弱 ETag 时返回完整文件', async () => {
    const { etag, 'last-modified': lastModified } = (await request({})).headers
    assert.equal((await request({ range: 'bytes=0-0', 'if-range': etag })).statusCode, 206)
    assert.equal((await request({ range: 'bytes=0-0', 'if-range': lastModified })).statusCode, 206)
    for (const ifRange of ['"other"', `W/${etag}`, 'Thu, 01 Jan 1970 00:00:00 GMT']) {
      assert.equal((await request({ range: 'bytes=0-0', 'if-range': ifRange })).statusCode, 200)
    }
  })

  test('If-None-Match 与 ETag 相同时返回 304', async () => {
    const { etag } = (await request({})).headers
    assert.equal((await request({ 'if-none-match': etag })).statusCode, 304)
  })
})

describe('签名下载链接', () => {
  test('私有根目录生成签名链接，不登录即可下载并续传', async () => {
    const app = await buildApp()
    const [link] = await createLinks(await loginAs(app), 'private', ['secret.txt'])
    assert.match(link, /^\/dl\/[^/]+\/secret\.txt$/)
    const response = await app.inject(link)
    assert.equal(response.body, CONTENT)
    assert.match(String(response.headers['content-disposition']), /^attachment;/)
    assert.equal(response.headers['content-security-policy'], 'sandbox')
    const partial = await app.inject({ url: link, headers: { range: 'bytes=5-' } })
    assert.equal(partial.statusCode, 206)
    assert.equal(partial.body, '56789')
  })

  test('文件夹展开为各级子文件夹里的文件，跳过被排除的内容', async () => {
    const app = await buildApp()
    const links = await createLinks(await loginAs(app), 'private', ['folder'])
    const bodies = await Promise.all(links.map(async (link) => (await app.inject(link)).body))
    assert.deepEqual(bodies.sort(), ['a', 'b'])
  })

  test('公开根目录生成直链；配置了 publicUrl 时用它，否则按可信代理的 X-Forwarded-Proto 拼出地址', async () => {
    const configured = await loginAs(
      await buildApp({
        config: {
          server: {
            listen: '127.0.0.1:8080',
            dataDir: join(base, 'data'),
            publicUrl: 'https://files.example.com/',
          },
        },
      }),
    )
    const response = await configured({
      method: 'POST',
      url: '/api/download-links',
      payload: { root: 'public', paths: ['docs/file.txt'] },
    })
    assert.deepEqual(response.json().urls, ['https://files.example.com/f/public/docs/file.txt'])
    const send = await loginAs(await buildApp())
    const proxied = await send({
      method: 'POST',
      url: '/api/download-links',
      payload: { root: 'public', paths: ['docs/file.txt'] },
      remoteAddress: '10.0.0.1',
      headers: { host: 'files.example.com', 'x-forwarded-proto': 'https' },
    })
    assert.deepEqual(proxied.json().urls, ['https://files.example.com/f/public/docs/file.txt'])
  })

  test('签名被篡改或链接过期时返回 403', async () => {
    const app = await buildApp()
    const [link] = await createLinks(await loginAs(app), 'private', ['secret.txt'])
    const [, , token, name] = link.split('/')
    const [payload, signature] = token.split('.')
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(payload, 'base64url').toString()),
        path: 'folder/a.txt',
      }),
    ).toString('base64url')
    assert.equal((await app.inject(`/dl/${forged}.${signature}/${name}`)).statusCode, 403)
    const issuedAt = now
    try {
      now += 24 * HOUR_MS
      const expired = await app.inject(link)
      assert.equal(expired.statusCode, 403)
      assert.equal(expired.json().code, 'INVALID_DOWNLOAD_LINK')
    } finally {
      now = issuedAt
    }
  })

  test('作废后已发出的链接失效，新生成的链接可用；改密码后旧链接同样失效', async () => {
    const key = randomBytes(32)
    const app = await buildApp({ downloadLinkKey: key })
    const send = await loginAs(app)
    const [old] = await createLinks(send, 'private', ['secret.txt'])
    const otherPassword = await buildApp({
      downloadLinkKey: key,
      passwordHash: await hashPassword('other'),
    })
    assert.equal((await otherPassword.inject(old)).statusCode, 403)
    assert.equal(
      (await send({ method: 'POST', url: '/api/download-links/revoke' })).statusCode,
      204,
    )
    assert.equal((await app.inject(old)).statusCode, 403)
    const [fresh] = await createLinks(send, 'private', ['secret.txt'])
    assert.equal((await app.inject(fresh)).statusCode, 200)
  })

  test('下载时重新检查排除规则', async () => {
    const downloadLinkKey = randomBytes(32)
    const app = await buildApp({ downloadLinkKey })
    const [link] = await createLinks(await loginAs(app), 'private', ['secret.txt'])
    const stricter = await buildApp({ downloadLinkKey, config: { exclude: ['secret.txt'] } })
    assert.equal((await stricter.inject(link)).statusCode, 404)
  })

  test('访客不能生成或作废下载链接', async () => {
    const app = await buildApp()
    const generate = await app.inject({
      method: 'POST',
      url: '/api/download-links',
      payload: { root: 'public', paths: ['docs/file.txt'] },
    })
    assert.equal(generate.statusCode, 401)
    const revoke = await app.inject({ method: 'POST', url: '/api/download-links/revoke' })
    assert.equal(revoke.statusCode, 401)
  })
})
