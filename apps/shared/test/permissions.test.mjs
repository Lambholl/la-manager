import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canAccessRoot, isOperationAllowed } from '../src/auth/permissions.ts'

const CLOSED = { allowSearch: false, allowArchive: false }

test('访客只能浏览公开根目录，管理员能浏览全部根目录', () => {
  assert.equal(canAccessRoot('visitor', 'browse', true, CLOSED), true)
  assert.equal(canAccessRoot('visitor', 'browse', false, CLOSED), false)
  assert.equal(canAccessRoot('admin', 'browse', false, CLOSED), true)
})

test('访客的搜索和打包下载跟随配置开关，且只限公开根目录', () => {
  assert.equal(isOperationAllowed('visitor', 'search', CLOSED), false)
  assert.equal(isOperationAllowed('visitor', 'archive', CLOSED), false)
  const open = { allowSearch: true, allowArchive: true }
  assert.equal(canAccessRoot('visitor', 'search', true, open), true)
  assert.equal(canAccessRoot('visitor', 'archive', true, open), true)
  assert.equal(canAccessRoot('visitor', 'search', false, open), false)
})

test('访客不能执行写操作和管理操作', () => {
  for (const operation of ['write', 'manageTrash', 'createDownloadLinks', 'revokeDownloadLinks']) {
    const open = { allowSearch: true, allowArchive: true }
    assert.equal(isOperationAllowed('visitor', operation, open), false, operation)
    assert.equal(isOperationAllowed('admin', operation, CLOSED), true, operation)
  }
})
