import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { assertRootAccess } from '../src/auth/auth-hooks.ts'
import { ClientIpResolver } from '../src/auth/client-ip.ts'
import {
  BASE_DELAY_MS,
  FREE_FAILURES_PER_SOURCE,
  GLOBAL_FAILURE_LIMIT,
  GLOBAL_WINDOW_MS,
  LoginLimiter,
} from '../src/auth/login-limiter.ts'
import { hashPassword } from '../src/auth/password.ts'
import { SESSION_RENEW_INTERVAL_MS, SESSION_TTL_MS } from '../src/auth/session.ts'
import { configSchema } from '../src/config/schema.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)
const SESSION_KEY = randomBytes(32)
const ROOTS_BASE = await mkdtemp(join(tmpdir(), 'la-manager-auth-'))
await mkdir(join(ROOTS_BASE, 'public'))
await mkdir(join(ROOTS_BASE, 'private'))

/**
 * @param {string} passwordHash
 * @param {boolean} [allowHttpLogin]
 */
function parseConfig(passwordHash, allowHttpLogin = false) {
  return configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(ROOTS_BASE, 'data'), allowHttpLogin },
    auth: { username: 'admin', passwordHash },
    roots: [
      { name: 'public', path: join(ROOTS_BASE, 'public'), isPublic: true },
      { name: 'private', path: join(ROOTS_BASE, 'private') },
    ],
  })
}

const SANDBOX = await Sandbox.create(parseConfig(''))

after(async () => {
  await rm(ROOTS_BASE, { recursive: true, force: true })
})

let now = 0
let authLog = []

/**
 * 按测试配置创建应用，另注册一个写操作路由和一个按根目录授权的浏览路由。
 *
 * @param {{ passwordHash?: string, allowHttpLogin?: boolean }} [options]
 */
function buildApp({ passwordHash = PASSWORD_HASH, allowHttpLogin = false } = {}) {
  const config = parseConfig(passwordHash, allowHttpLogin)
  const app = createApp(config, {
    sessionKey: SESSION_KEY,
    downloadLinkKey: SESSION_KEY,
    sandbox: SANDBOX,
    clock: () => now,
    writeAuthLog: (line) => authLog.push(line),
    isRequestLogEnabled: false,
  })
  app.post('/test/write', { config: { operation: 'write' } }, () => ({ isDone: true }))
  app.get('/test/roots/:root', { config: { operation: 'browse' } }, (request) => {
    assertRootAccess(request, config, request.params.root)
    return { isDone: true }
  })
  return app
}

/**
 * @param {import('fastify').FastifyInstance} app
 * @param {{ password?: string, isPersistent?: boolean, remoteAddress?: string }} [options]
 */
function login(app, { password = PASSWORD, isPersistent = false, remoteAddress } = {}) {
  return app.inject({
    method: 'POST',
    url: '/api/session',
    payload: { username: 'admin', password, isPersistent },
    remoteAddress,
  })
}

/** @param {import('light-my-request').Response} response */
function sessionCookie(response) {
  const header = response.headers['set-cookie']
  return String(header).split(';')[0]
}

beforeEach(() => {
  now = 1_700_000_000_000
  authLog = []
})

describe('路由声明', () => {
  test('没有声明操作的路由注册时报错', () => {
    const app = buildApp()
    assert.throws(() => app.get('/test/undeclared', () => ({})), /does not declare an operation/)
  })
})

describe('登录和会话', () => {
  test('未登录时身份为访客', async () => {
    const response = await buildApp().inject('/api/session')
    assert.deepEqual(response.json(), {
      identity: 'visitor',
      hasPublicRoot: true,
      permissionSettings: { allowSearch: false, allowArchive: false },
    })
  })

  test('登录成功后 cookie 带 HttpOnly、Secure、SameSite=Strict，会话身份为管理员', async () => {
    const app = buildApp()
    const response = await login(app)
    assert.equal(response.statusCode, 200)
    const header = String(response.headers['set-cookie'])
    for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Strict']) {
      assert.match(header, new RegExp(attribute))
    }
    assert.doesNotMatch(header, /Max-Age/)
    const session = await app.inject({
      url: '/api/session',
      headers: { cookie: sessionCookie(response) },
    })
    assert.equal(session.json().identity, 'admin')
    assert.equal(session.json().csrfToken, response.json().csrfToken)
  })

  test('打开 allowHttpLogin 时登录的 cookie 不带 Secure，会话照常可用', async () => {
    const app = buildApp({ allowHttpLogin: true })
    const response = await login(app)
    assert.equal(response.statusCode, 200)
    assert.doesNotMatch(String(response.headers['set-cookie']), /Secure/)
    const session = await app.inject({
      url: '/api/session',
      headers: { cookie: sessionCookie(response) },
    })
    assert.equal(session.json().identity, 'admin')
  })

  test('保持登录时 cookie 带过期时间', async () => {
    const response = await login(buildApp(), { isPersistent: true })
    assert.match(
      String(response.headers['set-cookie']),
      new RegExp(`Max-Age=${SESSION_TTL_MS / 1000}`),
    )
  })

  test('密码错误返回 401 并写一行固定格式的失败日志', async () => {
    const response = await login(buildApp(), { password: 'wrong', remoteAddress: '203.0.113.9' })
    assert.equal(response.statusCode, 401)
    assert.equal(response.json().code, 'INVALID_CREDENTIALS')
    assert.deepEqual(authLog, ['login_failed ip=203.0.113.9'])
  })

  test('配置里没有密码时返回 PASSWORD_NOT_SET', async () => {
    const response = await login(buildApp({ passwordHash: '' }))
    assert.equal(response.json().code, 'PASSWORD_NOT_SET')
  })

  test('篡改过的 cookie 视为未登录', async () => {
    const app = buildApp()
    const cookie = sessionCookie(await login(app))
    const tampered = `${cookie.slice(0, -2)}${cookie.endsWith('AA') ? 'BB' : 'AA'}`
    const response = await app.inject({ url: '/api/session', headers: { cookie: tampered } })
    assert.equal(response.json().identity, 'visitor')
  })

  test('密码哈希变化后已有会话失效', async () => {
    const cookie = sessionCookie(await login(buildApp()))
    const changed = buildApp({ passwordHash: await hashPassword('another password') })
    const response = await changed.inject({ url: '/api/session', headers: { cookie } })
    assert.equal(response.json().identity, 'visitor')
  })

  test('会话超过有效期失效，期间使用时续期', async () => {
    const app = buildApp()
    const cookie = sessionCookie(await login(app))
    now += SESSION_RENEW_INTERVAL_MS
    const renewed = await app.inject({ url: '/api/session', headers: { cookie } })
    assert.equal(renewed.json().identity, 'admin')
    const renewedCookie = sessionCookie(renewed)
    now += SESSION_TTL_MS - 1
    const stillValid = await app.inject({ url: '/api/session', headers: { cookie: renewedCookie } })
    assert.equal(stillValid.json().identity, 'admin')
    const expired = await app.inject({ url: '/api/session', headers: { cookie } })
    assert.equal(expired.json().identity, 'visitor')
  })
})

describe('授权和 CSRF', () => {
  test('访客调用写接口返回 401', async () => {
    const response = await buildApp().inject({ method: 'POST', url: '/test/write' })
    assert.equal(response.statusCode, 401)
    assert.equal(response.json().code, 'UNAUTHORIZED')
  })

  test('管理员的写请求没有或带错 CSRF token 时返回 403，带对时放行', async () => {
    const app = buildApp()
    const loggedIn = await login(app)
    const cookie = sessionCookie(loggedIn)
    const missing = await app.inject({ method: 'POST', url: '/test/write', headers: { cookie } })
    assert.equal(missing.statusCode, 403)
    assert.equal(missing.json().code, 'CSRF_REJECTED')
    const wrong = await app.inject({
      method: 'POST',
      url: '/test/write',
      headers: { cookie, 'x-csrf-token': 'wrong' },
    })
    assert.equal(wrong.statusCode, 403)
    const allowed = await app.inject({
      method: 'POST',
      url: '/test/write',
      headers: { cookie, 'x-csrf-token': loggedIn.json().csrfToken },
    })
    assert.equal(allowed.statusCode, 200)
  })

  test('访客访问私有或不存在的根目录都返回 404，公开根目录放行', async () => {
    const app = buildApp()
    const responses = await Promise.all(
      ['private', 'missing', 'public'].map((root) => app.inject(`/test/roots/${root}`)),
    )
    assert.deepEqual(
      responses.map((response) => response.statusCode),
      [404, 404, 200],
    )
    assert.deepEqual(responses[0].json(), responses[1].json())
  })

  test('管理员可以访问私有根目录', async () => {
    const app = buildApp()
    const cookie = sessionCookie(await login(app))
    const response = await app.inject({ url: '/test/roots/private', headers: { cookie } })
    assert.equal(response.statusCode, 200)
  })

  test('登出删除会话 cookie', async () => {
    const app = buildApp()
    const loggedIn = await login(app)
    const response = await app.inject({
      method: 'DELETE',
      url: '/api/session',
      headers: { cookie: sessionCookie(loggedIn), 'x-csrf-token': loggedIn.json().csrfToken },
    })
    assert.equal(response.statusCode, 204)
    assert.match(String(response.headers['set-cookie']), /^la_session=;.*Max-Age=0/)
  })
})

describe('登录限流', () => {
  test('同一 IP 连续失败后返回 429 和 Retry-After，限制期内正确密码也被拒绝', async () => {
    const app = buildApp()
    for (let attempt = 0; attempt < FREE_FAILURES_PER_SOURCE; attempt += 1) {
      assert.equal((await login(app, { password: 'wrong' })).statusCode, 401)
    }
    const limited = await login(app)
    assert.equal(limited.statusCode, 429)
    assert.equal(limited.json().code, 'LOGIN_RATE_LIMITED')
    assert.equal(limited.headers['retry-after'], String(BASE_DELAY_MS / 1000))
    now += BASE_DELAY_MS
    assert.equal((await login(app)).statusCode, 200)
  })

  test('其他 IP 不受影响', async () => {
    const app = buildApp()
    for (let attempt = 0; attempt < FREE_FAILURES_PER_SOURCE; attempt += 1) {
      await login(app, { password: 'wrong', remoteAddress: '203.0.113.1' })
    }
    assert.equal((await login(app, { remoteAddress: '203.0.113.2' })).statusCode, 200)
  })

  test('全局失败次数达到上限后所有来源都要等待', () => {
    const limiter = new LoginLimiter()
    for (let index = 0; index < GLOBAL_FAILURE_LIMIT; index += 1) {
      limiter.recordFailure(`198.51.100.${index % 250}`, now)
    }
    assert.deepEqual(limiter.check('192.0.2.1', now), {
      isAllowed: false,
      retryAfterMs: GLOBAL_WINDOW_MS,
    })
    assert.deepEqual(limiter.check('192.0.2.1', now + GLOBAL_WINDOW_MS), { isAllowed: true })
  })

  test('同一 /64 网段的 IPv6 地址共用计数', () => {
    const limiter = new LoginLimiter()
    for (let index = 0; index < FREE_FAILURES_PER_SOURCE; index += 1) {
      limiter.recordFailure(`2001:db8:1:2::${index + 1}`, now)
    }
    assert.equal(limiter.check('2001:db8:1:2:ffff::9', now).isAllowed, false)
    assert.equal(limiter.check('2001:db8:1:3::1', now).isAllowed, true)
  })
})

describe('客户端 IP', () => {
  const resolver = new ClientIpResolver(['127.0.0.1', '10.0.0.0/8'])

  test('直连地址不是可信代理时忽略 X-Forwarded-For', () => {
    assert.equal(resolver.resolve('203.0.113.5', '198.51.100.1'), '203.0.113.5')
  })

  test('经可信代理时从末尾跳过可信代理，取第一个不可信地址', () => {
    assert.equal(
      resolver.resolve('127.0.0.1', '198.51.100.7, 203.0.113.5, 10.1.2.3'),
      '203.0.113.5',
    )
  })

  test('Unix socket 的对端视为可信代理', () => {
    assert.equal(resolver.resolve(undefined, '203.0.113.5'), '203.0.113.5')
  })

  test('IPv4 映射的 IPv6 地址按 IPv4 匹配', () => {
    assert.equal(resolver.resolve('::ffff:127.0.0.1', '203.0.113.5'), '203.0.113.5')
  })
})
