// 检查仓库里的文本文件：UTF-8 无 BOM、LF 换行、没有替换字符和控制字符。
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { REPO_ROOT } from './repo-root.mjs'

const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.reports',
  '.claude',
  'node_modules',
  'dist',
  'out',
  'release',
  'coverage',
  'dev.local',
])
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.css',
  '.html',
  '.toml',
  '.service',
  '.sh',
])
const TEXT_NAMES = new Set([
  '.editorconfig',
  '.gitattributes',
  '.gitignore',
  '.npmrc',
  '.prettierignore',
  'LICENSE',
])
const decoder = new TextDecoder('utf-8', { fatal: true })
const errors = []
let checked = 0

function checkDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isSymbolicLink()) {
      continue
    }
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) {
        checkDirectory(path)
      }
      continue
    }
    if (!TEXT_EXTENSIONS.has(extname(entry.name)) && !TEXT_NAMES.has(entry.name)) {
      continue
    }
    const label = relative(REPO_ROOT, path)
    const bytes = readFileSync(path)
    checked += 1
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      errors.push(`${label}: UTF-8 BOM`)
    }
    let text
    try {
      text = decoder.decode(bytes)
    } catch {
      errors.push(`${label}: invalid UTF-8`)
      continue
    }
    if (text.includes('\r')) {
      errors.push(`${label}: expected LF line endings`)
    }
    const hasControlCharacter = Array.from(text).some((character) => {
      const code = character.charCodeAt(0)
      return code < 32 && ![9, 10].includes(code)
    })
    if (text.includes('\uFFFD') || hasControlCharacter) {
      errors.push(`${label}: replacement or control character`)
    }
  }
}

checkDirectory(REPO_ROOT)
if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log(`UTF-8 and line endings verified for ${checked} text files.`)
}
