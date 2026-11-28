import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth/password.ts'
import { configSchema } from '../src/config/schema.ts'
import { UPLOAD_IDLE_TIMEOUT_MS } from '../src/files/uploads.ts'
import { TRASH_DIRECTORY_NAME, UPLOAD_DIRECTORY_NAME } from '../src/sandbox/exclusion.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)
const BYTES_PER_MIB = 1024 * 1024
const CHUNK_BYTES = 8
// 与 tmpdir 不在同一个文件系统时用来测跨文件系统的上传。
const OTHER_DEVICE_BASE = '/dev/shm'
const IS_OTHER_DEVICE_AVAILABLE = await stat(OTHER_DEVICE_BASE).then(
  async (stats) => stats.dev !== (await stat(tmpdir())).dev,
  () => false,
)

let base = ''
let otherDeviceBase = ''
let now = 1_700_000_000_000

/**
 * 按测试目录创建应用：files 根目录，全局排除 `.git/` 和 `*.log`，每块内容最多 CHUNK_BYTES 字节。
 *
 * @param {Record<string, unknown>} [overrides] 覆盖配置的顶层键。
 */
async function buildApp(overrides = {}) {
  const config = configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(base, 'data') },
    auth: { username: 'admin', passwordHash: PASSWORD_HASH },
    exclude: ['.git/', '*.log'],
    upload: { chunkSizeMiB: CHUNK_BYTES / BYTES_PER_MIB },
    roots: [{ name: 'files', path: join(base, 'files') }],
    ...overrides,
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
  /** @param {{ method: string, url: string, payload?: unknown, headers?: object }} request */
  return (request) =>
    app.inject({
      ...request,
      headers: { ...request.headers, cookie, 'x-csrf-token': csrfToken },
    })
}

/**
 * 开始上传，返回响应。
 *
 * @param {Awaited<ReturnType<typeof loginAs>>} send
 * @param {Record<string, unknown>} body
 */
function start(send, body) {
  return send({ method: 'POST', url: '/api/roots/files/uploads', payload: body })
}

/**
 * 开始上传，返回上传的 id。
 *
 * @param {Awaited<ReturnType<typeof loginAs>>} send
 * @param {Record<string, unknown>} body
 */
async function startId(send, body) {
  const response = await start(send, body)
  assert.equal(response.statusCode, 201)
  return response.json().id
}

/**
 * 发送一块内容。
 *
 * @param {Awaited<ReturnType<typeof loginAs>>} send
 * @param {string} id
 * @param {number} offset
 * @param {string | Readable} payload
 */
function put(send, id, offset, payload) {
  return send({
    method: 'PUT',
    url: `/api/uploads/${id}?offset=${offset}`,
    headers: { 'content-type': 'application/octet-stream' },
    payload,
  })
}

/** @param {...string} segments */
function inFiles(...segments) {
  return join(base, 'files', ...segments)
}

/** 上传文件夹里剩下的临时文件。 */
async function listUploadFiles() {
  return readdir(inFiles(UPLOAD_DIRECTORY_NAME)).catch(() => [])
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'la-manager-uploads-'))
  await mkdir(inFiles(), { recursive: true })
  await mkdir(inFiles('.git'))
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
  if (otherDeviceBase !== '') {
    await rm(otherDeviceBase, { recursive: true, force: true })
    otherDeviceBase = ''
  }
})

describe('上传', () => {
  test('分块发送的内容收齐后放到目标位置，缺少的子文件夹随即新建', async () => {
    const send = await loginAs(await buildApp())
    const response = await start(send, { name: 'photos/2024/a.bin', size: 12 })
    assert.equal(response.json().chunkSizeBytes, CHUNK_BYTES)
    const { id } = response.json()
    assert.deepEqual((await put(send, id, 0, 'abcdefgh')).json(), { receivedBytes: 8 })
    assert.equal(await stat(inFiles('photos', '2024', 'a.bin')).catch(() => null), null)
    const last = await put(send, id, 8, 'ijkl')
    assert.equal(last.json().uploaded.path, 'photos/2024/a.bin')
    assert.equal(last.json().uploaded.entry.size, 12)
    assert.equal(await readFile(inFiles('photos', '2024', 'a.bin'), 'utf8'), 'abcdefghijkl')
    assert.deepEqual(await listUploadFiles(), [])
    assert.equal((await put(send, id, 12, '')).statusCode, 404)
  })

  test('同时开始上传到同一个还不存在的子文件夹时，不会误报同名', async () => {
    const send = await loginAs(await buildApp())
    const responses = await Promise.all(
      ['a.txt', 'b.txt', 'c.txt'].map((name) => start(send, { name: `new/sub/${name}`, size: 1 })),
    )
    assert.deepEqual(
      responses.map((response) => response.statusCode),
      [201, 201, 201],
    )
  })

  test('空文件在发送一次空内容后放到目标位置', async () => {
    const send = await loginAs(await buildApp())
    const id = await startId(send, { name: 'empty.txt', size: 0 })
    assert.equal((await put(send, id, 0, '')).json().uploaded.path, 'empty.txt')
    assert.equal(await readFile(inFiles('empty.txt'), 'utf8'), '')
  })

  test('一块内容超过 chunkSizeBytes 或超出文件大小时返回 413', async () => {
    const send = await loginAs(await buildApp())
    const id = await startId(send, { name: 'a.bin', size: CHUNK_BYTES * 2 })
    const tooLarge = await put(send, id, 0, 'x'.repeat(CHUNK_BYTES + 1))
    assert.equal(tooLarge.statusCode, 413)
    assert.equal(tooLarge.json().code, 'FILE_TOO_LARGE')
    assert.equal(
      (await put(send, id, 0, 'x'.repeat(CHUNK_BYTES))).json().receivedBytes,
      CHUNK_BYTES,
    )
    assert.equal((await put(send, id, CHUNK_BYTES, 'x'.repeat(CHUNK_BYTES + 1))).statusCode, 413)
    assert.equal(await stat(inFiles('a.bin')).catch(() => null), null)
  })

  test('文件超过 upload.maxFileSizeMiB 时开始上传就返回 413', async () => {
    const maxFileSizeMiB = 16 / BYTES_PER_MIB
    const send = await loginAs(await buildApp({ upload: { maxFileSizeMiB } }))
    const response = await start(send, { name: 'a.bin', size: maxFileSizeMiB * BYTES_PER_MIB + 1 })
    assert.equal(response.statusCode, 413)
    assert.equal(response.json().code, 'FILE_TOO_LARGE')
    assert.deepEqual(await listUploadFiles(), [])
  })

  test('目标文件或文件夹命中排除规则时返回 403', async () => {
    const send = await loginAs(await buildApp())
    for (const name of ['debug.log', '.git/config', `${UPLOAD_DIRECTORY_NAME}/x`]) {
      const response = await start(send, { name, size: 1 })
      assert.equal(response.statusCode, 403, name)
      assert.equal(response.json().code, 'PATH_EXCLUDED')
    }
    assert.deepEqual(await readdir(inFiles('.git')), [])
    assert.deepEqual(await listUploadFiles(), [])
  })

  test('同名文件：fail 在开始上传时返回 409，rename 改用编号名称，overwrite 把已有文件移入回收站', async () => {
    await writeFile(inFiles('a.txt'), 'old')
    const send = await loginAs(await buildApp())
    const failed = await start(send, { name: 'a.txt', size: 3 })
    assert.equal(failed.statusCode, 409)
    assert.equal(failed.json().code, 'ALREADY_EXISTS')

    const renameId = await startId(send, { name: 'a.txt', size: 3, onConflict: 'rename' })
    assert.equal((await put(send, renameId, 0, 'new')).json().uploaded.path, 'a (1).txt')
    assert.equal(await readFile(inFiles('a.txt'), 'utf8'), 'old')

    const overwriteId = await startId(send, { name: 'a.txt', size: 3, onConflict: 'overwrite' })
    assert.equal((await put(send, overwriteId, 0, 'new')).json().uploaded.path, 'a.txt')
    assert.equal(await readFile(inFiles('a.txt'), 'utf8'), 'new')
    const [trashId] = await readdir(inFiles(TRASH_DIRECTORY_NAME))
    assert.equal(await readFile(inFiles(TRASH_DIRECTORY_NAME, trashId, 'item'), 'utf8'), 'old')
  })

  test('取消后删除临时文件，不留下目标文件，之后发送内容返回 404', async () => {
    const send = await loginAs(await buildApp())
    const id = await startId(send, { name: 'a.bin', size: 12 })
    await put(send, id, 0, 'abcdefgh')
    const response = await send({ method: 'DELETE', url: `/api/uploads/${id}` })
    assert.equal(response.statusCode, 204)
    assert.deepEqual(await listUploadFiles(), [])
    assert.equal(await stat(inFiles('a.bin')).catch(() => null), null)
    assert.equal((await put(send, id, 8, 'ijkl')).statusCode, 404)
  })

  test('发送中途出错时不留下目标文件，已收到的字节数不变，可以从原位置重发', async () => {
    const send = await loginAs(await buildApp())
    const id = await startId(send, { name: 'a.bin', size: 12 })
    await put(send, id, 0, 'abcdefgh')
    const broken = new Readable({
      read() {
        this.push('ij')
        this.destroy(new Error('connection reset'))
      },
    })
    // 请求体出错时 inject 直接以这个错误失败，和连接中断时客户端收不到响应一致。
    await assert.rejects(put(send, id, 8, broken), /connection reset/)
    assert.equal(await stat(inFiles('a.bin')).catch(() => null), null)
    // 服务端关闭临时文件之前，这次上传仍处于写入状态。
    let gap
    do {
      await delay(1)
      gap = await put(send, id, 9, 'jkl')
    } while (gap.json().code === 'UPLOAD_BUSY')
    assert.equal(gap.json().code, 'UPLOAD_OFFSET_MISMATCH')
    assert.equal((await put(send, id, 8, 'ijkl')).json().uploaded.path, 'a.bin')
    assert.equal(await readFile(inFiles('a.bin'), 'utf8'), 'abcdefghijkl')
  })

  test('offset 大于已收到的字节数时返回 409，重发已收到的范围时覆盖原内容', async () => {
    const send = await loginAs(await buildApp())
    const id = await startId(send, { name: 'a.bin', size: 12 })
    const gap = await put(send, id, 4, 'efgh')
    assert.equal(gap.statusCode, 409)
    assert.equal(gap.json().code, 'UPLOAD_OFFSET_MISMATCH')
    await put(send, id, 0, 'abcdxxxx')
    assert.equal((await put(send, id, 4, 'efgh')).json().receivedBytes, 8)
    await put(send, id, 8, 'ijkl')
    assert.equal(await readFile(inFiles('a.bin'), 'utf8'), 'abcdefghijkl')
  })

  test('超过 UPLOAD_IDLE_TIMEOUT_MS 没有收到内容的上传被丢弃', async () => {
    const send = await loginAs(await buildApp())
    const idleId = await startId(send, { name: 'idle.bin', size: 12 })
    now += UPLOAD_IDLE_TIMEOUT_MS
    await startId(send, { name: 'other.bin', size: 12 })
    assert.equal((await put(send, idleId, 0, 'abcdefgh')).statusCode, 404)
    assert.equal((await listUploadFiles()).length, 1)
  })

  test('应用关闭时删除进行中上传的临时文件', async () => {
    const app = await buildApp()
    await startId(await loginAs(app), { name: 'a.bin', size: 12 })
    await app.close()
    assert.deepEqual(await listUploadFiles(), [])
  })

  test('访客开始上传返回 401', async () => {
    const response = await (
      await buildApp()
    ).inject({
      method: 'POST',
      url: '/api/roots/files/uploads',
      payload: { name: 'a.txt', size: 1 },
    })
    assert.equal(response.statusCode, 401)
  })

  test(
    '目标文件夹和上传文件夹不在同一个文件系统时返回 409 CROSS_DEVICE',
    { skip: IS_OTHER_DEVICE_AVAILABLE ? false : '没有与系统临时目录不同的文件系统' },
    async () => {
      otherDeviceBase = await mkdtemp(join(OTHER_DEVICE_BASE, 'la-manager-uploads-'))
      await symlink(otherDeviceBase, inFiles('mounted'))
      const send = await loginAs(await buildApp({ allowSymlinkOutsideRoot: true }))
      const response = await start(send, { path: 'mounted', name: 'a.bin', size: 1 })
      assert.equal(response.statusCode, 409)
      assert.equal(response.json().code, 'CROSS_DEVICE')
      assert.deepEqual(await readdir(otherDeviceBase), [])
    },
  )
})
