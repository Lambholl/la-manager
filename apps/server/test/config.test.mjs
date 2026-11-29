import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { parseCommandLine } from '../src/cli/command-line.ts'
import { loadConfig } from '../src/config/load-config.ts'

async function withConfigFile(dataDir, rootPath, callback) {
  const directory = await mkdtemp(join(tmpdir(), 'la-manager-config-'))
  try {
    const path = join(directory, 'config.toml')
    // TOML 单引号字符串不转义反斜杠，Windows 路径可以原样写入。
    const text = [
      '[server]',
      'listen = "127.0.0.1:18756"',
      `dataDir = '${dataDir}'`,
      '[auth]',
      'username = "admin"',
      '[[roots]]',
      'name = "files"',
      `path = '${rootPath}'`,
      '',
    ].join('\n')
    await writeFile(path, text)
    await callback(directory, path)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

test('配置里的相对路径按配置文件所在目录换算', async () => {
  await withConfigFile('data', '../shared', async (directory, path) => {
    const config = await loadConfig(path)
    assert.equal(config.server.dataDir, join(directory, 'data'))
    assert.equal(config.roots[0].path, resolve(directory, '..', 'shared'))
  })
})

test('配置里的绝对路径原样保留', async () => {
  const dataDir = join(tmpdir(), 'la-manager-data')
  const rootPath = join(tmpdir(), 'la-manager-files')
  await withConfigFile(dataDir, rootPath, async (_directory, path) => {
    const config = await loadConfig(path)
    assert.equal(config.server.dataDir, dataDir)
    assert.equal(config.roots[0].path, rootPath)
  })
})

test('-c 写在子命令前后都能取到配置文件路径', () => {
  const expected = { configPath: 'conf/la-manager.toml', command: 'passwd' }
  assert.deepEqual(parseCommandLine(['-c', 'conf/la-manager.toml', 'passwd']), expected)
  assert.deepEqual(parseCommandLine(['passwd', '-c', 'conf/la-manager.toml']), expected)
})
