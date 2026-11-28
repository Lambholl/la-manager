// 把可执行文件、前端构建产物、配置模板、systemd 单元和维护脚本打成 release/ 下的 amd64 deb 包。
// 运行前先生成 apps/server/out/la-manager 和 apps/web/dist/，入口是 `pnpm build:deb`。
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { REPO_ROOT } from './repo-root.mjs'

const PACKAGE_NAME = 'la-manager'
const ARCHITECTURE = 'amd64'
const MAINTAINER = 'Lambholl <lambhollcn@gmail.com>'
const HOMEPAGE = 'https://github.com/Lambholl/la-manager'
const EXECUTABLE = join(REPO_ROOT, 'apps', 'server', 'out', 'la-manager')
const WEB_DIRECTORY = join(REPO_ROOT, 'apps', 'web', 'dist')
const PACKAGING_DIRECTORY = join(REPO_ROOT, 'packaging', 'deb')
const RELEASE_DIRECTORY = join(REPO_ROOT, 'release')
const STAGING_DIRECTORY = join(RELEASE_DIRECTORY, 'deb-root')
const MAINTAINER_SCRIPTS = ['postinst', 'prerm', 'postrm']
const CONFIG_PATH = '/etc/la-manager/config.toml'

for (const path of [EXECUTABLE, join(WEB_DIRECTORY, 'index.html')]) {
  if (!existsSync(path)) {
    console.error(`缺少 ${path}，先运行 pnpm build 和 pnpm build:executable。`)
    process.exit(1)
  }
}

const { version: packageVersion } = JSON.parse(
  readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'),
)
// npm 的预发布版本 1.0.0-rc.1 在 deb 里写成 1.0.0~rc.1，才会排在 1.0.0 之前。
const debVersion = packageVersion.replace('-', '~')
const outputPath = join(
  RELEASE_DIRECTORY,
  `${PACKAGE_NAME}-${packageVersion}-linux-${ARCHITECTURE}.deb`,
)

rmSync(STAGING_DIRECTORY, { recursive: true, force: true })

const stage = (path) => join(STAGING_DIRECTORY, path)
const install = (source, target) => {
  mkdirSync(dirname(stage(target)), { recursive: true })
  cpSync(source, stage(target), { recursive: true })
}

install(EXECUTABLE, 'usr/lib/la-manager/la-manager')
install(WEB_DIRECTORY, 'usr/lib/la-manager/web')
mkdirSync(stage('usr/bin'), { recursive: true })
symlinkSync('../lib/la-manager/la-manager', stage('usr/bin/la-manager'))
install(join(REPO_ROOT, 'config.example.toml'), CONFIG_PATH.slice(1))
install(
  join(PACKAGING_DIRECTORY, 'la-manager.service'),
  'usr/lib/systemd/system/la-manager.service',
)
install(join(REPO_ROOT, 'LICENSE'), 'usr/share/doc/la-manager/copyright')
for (const script of MAINTAINER_SCRIPTS) {
  install(join(PACKAGING_DIRECTORY, script), `DEBIAN/${script}`)
}

// 构建机的 umask 和仓库里的文件权限不可控，逐个设置成安装后应有的权限。
let installedSizeKiB = 0
const normalizeModes = (directory) => {
  chmodSync(directory, 0o755)
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      normalizeModes(path)
    } else if (entry.isFile()) {
      chmodSync(path, 0o644)
      installedSizeKiB += Math.ceil(statSync(path).size / 1024)
    }
  }
}
normalizeModes(STAGING_DIRECTORY)
chmodSync(stage('usr/lib/la-manager/la-manager'), 0o755)
// 属组由 postinst 改为 la-manager，构建时系统用户还不存在。
chmodSync(stage(CONFIG_PATH.slice(1)), 0o640)
for (const script of MAINTAINER_SCRIPTS) {
  chmodSync(stage(`DEBIAN/${script}`), 0o755)
}

writeFileSync(stage('DEBIAN/conffiles'), `${CONFIG_PATH}\n`)
writeFileSync(
  stage('DEBIAN/control'),
  [
    `Package: ${PACKAGE_NAME}`,
    `Version: ${debVersion}`,
    `Architecture: ${ARCHITECTURE}`,
    `Maintainer: ${MAINTAINER}`,
    `Installed-Size: ${installedSizeKiB}`,
    'Depends: libc6 (>= 2.28)',
    'Section: web',
    'Priority: optional',
    `Homepage: ${HOMEPAGE}`,
    'Description: web file manager for server directories',
    ' Browse, upload, download, edit and share files in configured directories',
    ' through a web interface. Runs as a systemd service behind a reverse proxy.',
    '',
  ].join('\n'),
)

execFileSync('dpkg-deb', ['--root-owner-group', '--build', STAGING_DIRECTORY, outputPath], {
  stdio: 'inherit',
})
rmSync(STAGING_DIRECTORY, { recursive: true, force: true })
console.log(outputPath)
