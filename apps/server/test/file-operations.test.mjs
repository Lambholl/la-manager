import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth/password.ts'
import { configSchema } from '../src/config/schema.ts'
import { Sandbox } from '../src/sandbox/sandbox.ts'

const PASSWORD = 'correct horse'
const PASSWORD_HASH = await hashPassword(PASSWORD)
const BYTES_PER_MIB = 1024 * 1024
// 与 tmpdir 不在同一个文件系统时用来测跨文件系统的移动。
const OTHER_DEVICE_BASE = '/dev/shm'
const IS_OTHER_DEVICE_AVAILABLE = await stat(OTHER_DEVICE_BASE).then(
  async (stats) => stats.dev !== (await stat(tmpdir())).dev,
  () => false,
)

let base = ''
let otherDeviceBase = ''

/**
 * 按测试目录创建应用：public 和 private 两个根目录，全局排除 `.git/`，private 另外排除 `*.log`。
 *
 * @param {Record<string, unknown>} [overrides] 覆盖配置的顶层键。
 * @param {{ name: string, path: string }[]} [extraRoots]
 */
async function buildApp(overrides = {}, extraRoots = []) {
  const config = configSchema.parse({
    server: { listen: '127.0.0.1:8080', dataDir: join(base, 'data') },
    auth: { username: 'admin', passwordHash: PASSWORD_HASH },
    exclude: ['.git/'],
    roots: [
      { name: 'public', path: join(base, 'public'), isPublic: true },
      { name: 'private', path: join(base, 'private'), exclude: ['*.log'] },
      ...extraRoots,
    ],
    ...overrides,
  })
  return createApp(config, {
    sessionKey: randomBytes(32),
    downloadLinkKey: randomBytes(32),
    sandbox: await Sandbox.create(config),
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
  /** @param {{ method: string, url: string, payload?: unknown }} request */
  return (request) => app.inject({ ...request, headers: { cookie, 'x-csrf-token': csrfToken } })
}

/** @param {...string} segments */
function inBase(...segments) {
  return join(base, ...segments)
}

/** @param {string} path */
async function exists(path) {
  try {
    await lstat(path)
    return true
  } catch {
    return false
  }
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'la-manager-operations-'))
  await mkdir(inBase('public', 'docs', 'nested'), { recursive: true })
  await mkdir(inBase('public', 'docs', '.git'))
  await mkdir(inBase('private'))
  await writeFile(inBase('public', 'docs', 'a.txt'), 'a')
  await writeFile(inBase('public', 'docs', 'nested', 'b.txt'), 'b')
  await writeFile(inBase('public', 'docs', 'debug.log'), 'log')
  await writeFile(inBase('public', 'docs', '.git', 'config'), 'git')
  await symlink('nested/b.txt', inBase('public', 'docs', 'link'))
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
  if (otherDeviceBase !== '') {
    await rm(otherDeviceBase, { recursive: true, force: true })
    otherDeviceBase = ''
  }
})

describe('权限', () => {
  test('访客对所有写接口都得到 401', async () => {
    const app = await buildApp()
    const requests = [
      { method: 'POST', url: '/api/roots/public/entries', payload: {} },
      { method: 'POST', url: '/api/roots/public/rename', payload: {} },
      { method: 'POST', url: '/api/move', payload: {} },
      { method: 'POST', url: '/api/copy', payload: {} },
      { method: 'PUT', url: '/api/roots/public/text', payload: {} },
    ]
    for (const request of requests) {
      assert.equal((await app.inject(request)).statusCode, 401, request.url)
    }
  })
})

describe('新建', () => {
  test('新建文件和文件夹，返回新条目', async () => {
    const send = await loginAs(await buildApp())
    const file = await send({
      method: 'POST',
      url: '/api/roots/public/entries',
      payload: { path: 'docs', name: 'new.txt', kind: 'file' },
    })
    assert.equal(file.statusCode, 201)
    assert.equal(file.json().entry.kind, 'file')
    assert.equal(await readFile(inBase('public', 'docs', 'new.txt'), 'utf8'), '')
    const directory = await send({
      method: 'POST',
      url: '/api/roots/public/entries',
      payload: { name: 'folder', kind: 'directory' },
    })
    assert.equal(directory.json().entry.kind, 'directory')
    assert.equal((await stat(inBase('public', 'folder'))).isDirectory(), true)
  })

  test('同名条目已存在时返回 409，不改动已有文件', async () => {
    const send = await loginAs(await buildApp())
    for (const kind of ['file', 'directory']) {
      const response = await send({
        method: 'POST',
        url: '/api/roots/public/entries',
        payload: { path: 'docs', name: 'a.txt', kind },
      })
      assert.equal(response.json().code, 'ALREADY_EXISTS')
    }
    assert.equal(await readFile(inBase('public', 'docs', 'a.txt'), 'utf8'), 'a')
  })

  test('新名称命中排除规则时返回 403 PATH_EXCLUDED', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/roots/public/entries',
      payload: { name: '.git', kind: 'directory' },
    })
    assert.equal(response.statusCode, 403)
    assert.equal(response.json().code, 'PATH_EXCLUDED')
    assert.equal(await exists(inBase('public', '.git')), false)
  })
})

describe('改名', () => {
  test('改名后条目只在新名称下存在', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/roots/public/rename',
      payload: { path: 'docs/a.txt', name: 'renamed.txt' },
    })
    assert.equal(response.json().entry.name, 'renamed.txt')
    assert.equal(await exists(inBase('public', 'docs', 'a.txt')), false)
    assert.equal(await readFile(inBase('public', 'docs', 'renamed.txt'), 'utf8'), 'a')
  })

  test('改成已有的名称时返回 409，两个条目都不变', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/roots/public/rename',
      payload: { path: 'docs/a.txt', name: 'debug.log' },
    })
    assert.equal(response.json().code, 'ALREADY_EXISTS')
    assert.equal(await readFile(inBase('public', 'docs', 'a.txt'), 'utf8'), 'a')
    assert.equal(await readFile(inBase('public', 'docs', 'debug.log'), 'utf8'), 'log')
  })

  test('符号链接改名时只改链接本身', async () => {
    const send = await loginAs(await buildApp())
    await send({
      method: 'POST',
      url: '/api/roots/public/rename',
      payload: { path: 'docs/link', name: 'link2' },
    })
    assert.equal(await readlink(inBase('public', 'docs', 'link2')), join('nested', 'b.txt'))
    assert.equal(await readFile(inBase('public', 'docs', 'nested', 'b.txt'), 'utf8'), 'b')
  })
})

describe('移动', () => {
  test('文件夹移动到另一个根目录，被排除的内容随之移动', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/move',
      payload: {
        source: { root: 'public', path: 'docs' },
        destination: { root: 'private', path: '' },
      },
    })
    assert.equal(response.json().path, 'docs')
    assert.equal(await exists(inBase('public', 'docs')), false)
    assert.equal(await readFile(inBase('private', 'docs', '.git', 'config'), 'utf8'), 'git')
  })

  test('移动到自身或子文件夹里时返回 400 TARGET_INSIDE_SOURCE', async () => {
    const send = await loginAs(await buildApp())
    for (const path of ['docs', 'docs/nested']) {
      const response = await send({
        method: 'POST',
        url: '/api/move',
        payload: {
          source: { root: 'public', path: 'docs' },
          destination: { root: 'public', path },
        },
      })
      assert.equal(response.json().code, 'TARGET_INSIDE_SOURCE')
    }
    assert.equal(await exists(inBase('public', 'docs', 'a.txt')), true)
  })

  test('目标已有同名条目时默认返回 409，onConflict 为 rename 时改用加编号的名称', async () => {
    await writeFile(inBase('public', 'a.txt'), 'other')
    const send = await loginAs(await buildApp())
    const request = (onConflict) =>
      send({
        method: 'POST',
        url: '/api/move',
        payload: {
          source: { root: 'public', path: 'docs/a.txt' },
          destination: { root: 'public', path: '' },
          onConflict,
        },
      })
    assert.equal((await request(undefined)).json().code, 'ALREADY_EXISTS')
    assert.equal((await request('rename')).json().path, 'a (1).txt')
    assert.equal(await readFile(inBase('public', 'a.txt'), 'utf8'), 'other')
    assert.equal(await readFile(inBase('public', 'a (1).txt'), 'utf8'), 'a')
  })

  test('目标命中排除规则时返回 403，源不变', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/move',
      payload: {
        source: { root: 'public', path: 'docs/debug.log' },
        destination: { root: 'private', path: '' },
      },
    })
    assert.equal(response.json().code, 'PATH_EXCLUDED')
    assert.equal(await exists(inBase('public', 'docs', 'debug.log')), true)
  })

  test(
    '跨文件系统移动时返回 409 CROSS_DEVICE，源不变',
    { skip: IS_OTHER_DEVICE_AVAILABLE ? false : '没有与系统临时目录不同的文件系统' },
    async () => {
      otherDeviceBase = await mkdtemp(join(OTHER_DEVICE_BASE, 'la-manager-operations-'))
      const send = await loginAs(await buildApp({}, [{ name: 'other', path: otherDeviceBase }]))
      const response = await send({
        method: 'POST',
        url: '/api/move',
        payload: {
          source: { root: 'public', path: 'docs' },
          destination: { root: 'other', path: '' },
        },
      })
      assert.equal(response.statusCode, 409)
      assert.equal(response.json().code, 'CROSS_DEVICE')
      assert.equal(await exists(inBase('public', 'docs', 'a.txt')), true)
      assert.equal(await exists(join(otherDeviceBase, 'docs')), false)
    },
  )
})

describe('覆盖', () => {
  test('移动时覆盖已有的同名条目，被覆盖的条目移入回收站', async () => {
    await writeFile(inBase('public', 'a.txt'), 'old')
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/move',
      payload: {
        source: { root: 'public', path: 'docs/a.txt' },
        destination: { root: 'public', path: '' },
        onConflict: 'overwrite',
      },
    })
    assert.equal(response.json().path, 'a.txt')
    assert.equal(await readFile(inBase('public', 'a.txt'), 'utf8'), 'a')
    const trash = await send({ method: 'GET', url: '/api/roots/public/trash' })
    assert.deepEqual(
      trash.json().items.map((item) => item.path),
      ['a.txt'],
    )
  })

  test('覆盖的条目是源本身或包含源时返回 400 SOURCE_INSIDE_TARGET，什么都不变', async () => {
    await mkdir(inBase('public', 'docs', 'docs'))
    const send = await loginAs(await buildApp())
    // 第一个请求覆盖源本身；第二个请求要覆盖的 public/docs 包含源 public/docs/docs。
    const requests = [
      { source: 'docs/a.txt', destination: 'docs' },
      { source: 'docs/docs', destination: '' },
    ]
    for (const { source, destination } of requests) {
      const response = await send({
        method: 'POST',
        url: '/api/copy',
        payload: {
          source: { root: 'public', path: source },
          destination: { root: 'public', path: destination },
          onConflict: 'overwrite',
        },
      })
      assert.equal(response.json().code, 'SOURCE_INSIDE_TARGET', source)
    }
    assert.equal(await readFile(inBase('public', 'docs', 'a.txt'), 'utf8'), 'a')
  })

  test('被覆盖的文件夹里有被排除的内容时返回 409，源和目标都不变', async () => {
    await mkdir(inBase('private', 'docs', '.git'), { recursive: true })
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/move',
      payload: {
        source: { root: 'public', path: 'docs' },
        destination: { root: 'private', path: '' },
        onConflict: 'overwrite',
      },
    })
    assert.equal(response.json().code, 'CONTAINS_EXCLUDED')
    assert.equal(await exists(inBase('public', 'docs', 'a.txt')), true)
    assert.equal(await exists(inBase('private', 'docs', '.git')), true)
  })
})

describe('复制', () => {
  test('复制文件夹时跳过源和目标位置排除的内容，符号链接复制链接本身', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/copy',
      payload: {
        source: { root: 'public', path: 'docs' },
        destination: { root: 'private', path: '' },
      },
    })
    assert.equal(response.json().entry.kind, 'directory')
    assert.equal(await readFile(inBase('private', 'docs', 'nested', 'b.txt'), 'utf8'), 'b')
    assert.equal(await readlink(inBase('private', 'docs', 'link')), join('nested', 'b.txt'))
    // .git 被全局规则排除，debug.log 被目标根目录 private 的规则排除。
    assert.equal(await exists(inBase('private', 'docs', '.git')), false)
    assert.equal(await exists(inBase('private', 'docs', 'debug.log')), false)
    assert.equal(await readFile(inBase('public', 'docs', 'debug.log'), 'utf8'), 'log')
  })

  test('复制到自身里面时返回 400 TARGET_INSIDE_SOURCE，不留下任何内容', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/copy',
      payload: {
        source: { root: 'public', path: 'docs' },
        destination: { root: 'public', path: 'docs/nested' },
      },
    })
    assert.equal(response.json().code, 'TARGET_INSIDE_SOURCE')
    assert.equal(await exists(inBase('public', 'docs', 'nested', 'docs')), false)
  })

  test('复制到同一个文件夹且 onConflict 为 rename 时生成副本', async () => {
    const send = await loginAs(await buildApp())
    const response = await send({
      method: 'POST',
      url: '/api/copy',
      payload: {
        source: { root: 'public', path: 'docs' },
        destination: { root: 'public', path: '' },
        onConflict: 'rename',
      },
    })
    assert.equal(response.json().path, 'docs (1)')
    assert.equal(await readFile(inBase('public', 'docs (1)', 'a.txt'), 'utf8'), 'a')
  })
})

describe('文本编辑', () => {
  test('访客能读取公开根目录里的文本，私有根目录返回 404', async () => {
    await writeFile(inBase('private', 'secret.txt'), 'secret')
    const app = await buildApp()
    const publicText = await app.inject('/api/roots/public/text?path=docs/a.txt')
    assert.equal(publicText.json().content, 'a')
    const privateText = await app.inject('/api/roots/private/text?path=secret.txt')
    assert.equal(privateText.statusCode, 404)
  })

  test('保存后内容替换，BOM、权限和 inode 保持不变', async () => {
    const path = inBase('public', 'docs', 'bom.txt')
    await writeFile(path, '﻿old\r\n')
    await chmod(path, 0o640)
    const before = await stat(path)
    const send = await loginAs(await buildApp())
    const read = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/bom.txt' })
    assert.equal(read.json().content, '﻿old\r\n')
    const saved = await send({
      method: 'PUT',
      url: '/api/roots/public/text',
      payload: { path: 'docs/bom.txt', content: '﻿new\r\n', version: read.json().version },
    })
    assert.equal(saved.statusCode, 200)
    assert.deepEqual(await readFile(path), Buffer.from('﻿new\r\n'))
    const after = await stat(path)
    assert.equal(after.ino, before.ino)
    assert.equal(after.mode, before.mode)
    const reread = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/bom.txt' })
    assert.equal(reread.json().version, saved.json().version)
  })

  test('文件在读取后被修改时保存返回 409 FILE_MODIFIED，文件不变', async () => {
    const send = await loginAs(await buildApp())
    const read = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/a.txt' })
    await writeFile(inBase('public', 'docs', 'a.txt'), 'changed outside')
    const response = await send({
      method: 'PUT',
      url: '/api/roots/public/text',
      payload: { path: 'docs/a.txt', content: 'mine', version: read.json().version },
    })
    assert.equal(response.statusCode, 409)
    assert.equal(response.json().code, 'FILE_MODIFIED')
    assert.equal(await readFile(inBase('public', 'docs', 'a.txt'), 'utf8'), 'changed outside')
  })

  test('超过 editor.maxFileSizeMiB 的文件不能读取，超过的内容不能保存', async () => {
    const maxFileSizeMiB = 1 / 1024
    const maxBytes = maxFileSizeMiB * BYTES_PER_MIB
    await writeFile(inBase('public', 'docs', 'big.txt'), 'x'.repeat(maxBytes + 1))
    const send = await loginAs(await buildApp({ editor: { maxFileSizeMiB } }))
    const read = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/big.txt' })
    assert.equal(read.statusCode, 413)
    assert.equal(read.json().code, 'FILE_TOO_LARGE')
    const current = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/a.txt' })
    const saved = await send({
      method: 'PUT',
      url: '/api/roots/public/text',
      payload: {
        path: 'docs/a.txt',
        content: 'x'.repeat(maxBytes + 1),
        version: current.json().version,
      },
    })
    assert.equal(saved.json().code, 'FILE_TOO_LARGE')
    assert.equal(await readFile(inBase('public', 'docs', 'a.txt'), 'utf8'), 'a')
  })

  test('不是 UTF-8 的文件返回 415 NOT_TEXT，文件夹返回 400 NOT_A_FILE', async () => {
    await writeFile(inBase('public', 'docs', 'binary.bin'), Buffer.from([0xff, 0xfe, 0x00, 0xc3]))
    const send = await loginAs(await buildApp())
    const binary = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/binary.bin' })
    assert.equal(binary.statusCode, 415)
    assert.equal(binary.json().code, 'NOT_TEXT')
    const folder = await send({ method: 'GET', url: '/api/roots/public/text?path=docs/nested' })
    assert.equal(folder.json().code, 'NOT_A_FILE')
  })
})
