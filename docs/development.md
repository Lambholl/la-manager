# 开发指南

本文档面向参与 λ-manager 开发、构建与发布的开发者。应用使用说明见 [README](../README.md)，架构设计、接口约定与当前状态见[项目记忆](../.project-memory/INDEX.md)。以下命令均在仓库根目录执行。

## 目录

- [快速开始](#快速开始)
- [环境要求](#环境要求)
- [常用命令](#常用命令)
- [仓库结构](#仓库结构)
- [本地开发与调试](#本地开发与调试)
  - [开发配置与目录](#开发配置与目录)
  - [演示数据](#演示数据)
  - [组件展示页](#组件展示页)
- [运行时配置与命令行](#运行时配置与命令行)
  - [环境变量](#环境变量)
  - [命令行子命令](#命令行子命令)
  - [配置文件与数据目录](#配置文件与数据目录)
- [构建与打包](#构建与打包)
  - [构建产物与可执行文件](#构建产物与可执行文件)
  - [deb 包结构与安装布局](#deb-包结构与安装布局)
  - [安装、升级与卸载行为](#安装升级与卸载行为)
  - [Windows zip 结构](#windows-zip-结构)
- [CI 与发布流程](#ci-与发布流程)
  - [日常 CI](#日常-ci)
  - [版本号与发布步骤](#版本号与发布步骤)
- [代码检查与依赖管理](#代码检查与依赖管理)
  - [依赖版本与安装策略](#依赖版本与安装策略)
  - [编码规范与模块边界](#编码规范与模块边界)
- [常见问题](#常见问题)

## 快速开始

```bash
pnpm install
pnpm dev:passwd
pnpm dev
```

- 首次运行 `pnpm dev` 或 `pnpm dev:passwd` 时会自动生成 `dev.local/` 开发目录和默认配置；开发配置初始没有密码，登录前须先运行 `pnpm dev:passwd`。
- `pnpm dev` 同时启动后端（`127.0.0.1:8080`，修改源码后自动重启）与 Vite 前端开发服务器（`http://localhost:5173`，监听 `0.0.0.0`），并把 `/api/`、`/f/`、`/dl/` 转发给后端。
- 提交代码前运行 `pnpm check` 和 `pnpm test`。

## 环境要求

| 工具 | 要求 |
| --- | --- |
| Node.js | `^22.13.0` 或 `>=24.0.0`（见 [package.json](../package.json) `engines`）；需支持 `--experimental-strip-types` 类型擦除，部分 Linux 发行版自带包可能裁掉了此功能，建议改用 nodejs.org 官方构建或版本管理器 |
| pnpm | `10.34.8`（由 `package.json` 的 `packageManager` 与 `engines.pnpm` 固定；[.npmrc](../.npmrc) 开启了 `engine-strict=true`） |
| `dpkg-deb` | 仅执行 `pnpm build:deb` 构建 deb 包时需要（Debian / Ubuntu 由 `dpkg` 包提供） |
| `mkfifo` | 可选；`pnpm dev:seed` 生成演示 FIFO 文件时调用，缺失时自动跳过 |

从其他操作系统复制仓库到 Linux 后，若出现平台相关的二进制异常，删除 `node_modules` 后重新运行 `pnpm install`。

## 常用命令

以下命令均在仓库根目录执行：

| 分类 | 命令 | 作用 |
| --- | --- | --- |
| 开发 | `pnpm dev` | 同时启动后端与前端开发服务器；Ctrl+C 同时停止两者 |
| 开发 | `pnpm dev:passwd` | 为 `dev.local/config.toml` 设置管理员密码 |
| 开发 | `pnpm dev:seed` | 在 `dev.local/files/demo/` 生成演示文件 |
| 检查与测试 | `pnpm check` | 依次运行类型检查、ESLint、构建、依赖版本写法检查、文本编码检查与 Prettier，任一步失败即停止 |
| 检查与测试 | `pnpm format` | 自动修复 ESLint 可修复项并运行 Prettier |
| 检查与测试 | `pnpm typecheck` / `pnpm lint` | 单独运行全工作区类型检查或 ESLint（`--max-warnings 0`） |
| 检查与测试 | `pnpm test` | 运行各包 `test/` 下的 `*.test.mjs` 自动化测试 |
| 构建与打包 | `pnpm build` | 构建前端静态资源与后端单文件 bundle |
| 构建与打包 | `pnpm build:executable` | 构建后端内嵌 Node 24 的 `linux-x64` 可执行文件 |
| 构建与打包 | `pnpm build:executable:win` | 构建后端内嵌 Node 24 的 `win-x64` 可执行文件 |
| 构建与打包 | `pnpm build:deb` | 依次构建前后端和可执行文件，生成 amd64 deb 安装包 |
| 构建与打包 | `pnpm build:windows` | 依次构建前后端和 `win-x64` 可执行文件，生成 Windows x64 便携 zip |

可用 `pnpm --filter @la-manager/<包名> <脚本>`（如 `server`、`web`、`shared`）单独运行某个工作区包的 `typecheck`、`test` 或 `build`。`pnpm check` 不包含 `pnpm test`。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `apps/shared` | 前后端共用的接口路径、zod schema、错误码、权限矩阵与路径段纯逻辑 |
| `apps/server` | Fastify 后端服务、`passwd` 子命令、路径沙箱、可执行文件打包脚本与后端测试 |
| `apps/web` | React 单页应用、主题样式、三语语言包、预览与编辑器、组件展示页 `showcase.html` |
| `packaging/deb` | systemd 单元文件 `la-manager.service` 与 deb 维护脚本（`postinst`、`prerm`、`postrm`） |
| `packaging/windows` | Windows zip 自带的 `config.toml` |
| `scripts` | 开发启动、演示数据生成、deb 和 Windows zip 打包与仓库检查脚本 |
| `.github/workflows` | CI 与发布工作流 |
| `.project-memory` | 需求、架构、决定、代码地图、验收标准与测试记录 |

## 本地开发与调试

### 开发配置与目录

`pnpm dev` 和 `pnpm dev:passwd` 由 [scripts/dev.mjs](../scripts/dev.mjs) 驱动，首次运行时创建 `dev.local/`（已被 Git 忽略，可随时删除重建）：

- `dev.local/config.toml`：开发用配置文件，默认监听 `127.0.0.1:8080`、用户名为 `admin`、开启 `allowHttpLogin = true`（便于局域网设备通过 HTTP 地址访问开发服务器时登录），并将 `dev.local/files` 登记为唯一的 `[[roots]]`（名称 `files`）。
- `dev.local/data/`：开发用数据目录，存放自动生成的 `session.key` 与 `download-link.key`。
- `dev.local/files/`：开发用根目录。

[apps/web/vite.config.ts](../apps/web/vite.config.ts) 让 Vite 监听 `0.0.0.0:5173`，并将 `^/(api|f|dl)/` 代理到 `LA_MANAGER_DEV_API`（默认 `http://127.0.0.1:8080`），同时保留原 `Host` 头，使后端生成的签名下载链接仍指向开发服务器。

运行过 `pnpm build` 后，后端也会在 `http://127.0.0.1:8080` 提供 `apps/web/dist/` 中的前端页面，用于验证直接打开或刷新页面地址时的回退行为；后端只在启动时检查一次前端目录，重新构建后须重启 `pnpm dev`。

### 演示数据

运行 `pnpm dev:seed` 在 `dev.local/files/demo/` 生成测试用文件集，覆盖以下场景：

- 文本、Markdown（含 `<script>` 与 `onerror` 标签，用于验证预览清洗）、代码、CSV、PNG、SVG、WAV 与单页 PDF。
- 中日文文件名、emoji、超长文件名、含 `%`、`#`、`?` 的目录名、深层路径、空文件夹与 10000 个文件的目录。
- 64 MiB 稀疏大文件、指向文件/目录的符号链接、失效符号链接与 FIFO 管道文件，且顶层文件修改时间分散在过去一年内。

每次运行 `pnpm dev:seed` 都会先删除整个 `dev.local/files/demo/` 再重新生成，不要在其中存放个人文件。

### 组件展示页

`pnpm dev` 运行时访问 `http://localhost:5173/showcase.html` 可打开组件展示页。展示页不依赖后端，使用固定数据呈现应用布局与各组件状态，顶部控制条支持切换主题、界面语言和文件夹状态。`vite build` 只打包 `index.html`，展示页不会进入生产构建产物。

## 运行时配置与命令行

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `LA_MANAGER_CONFIG` | Linux：`/etc/la-manager/config.toml`；Windows：可执行文件所在目录的 `config.toml` | 配置文件路径，命令行参数 `-c` 优先于它；`pnpm dev` 与 `pnpm dev:passwd` 设为 `dev.local/config.toml` |
| `LA_MANAGER_WEB_DIR` | Linux：`/usr/lib/la-manager/web`；Windows：可执行文件所在目录的 `web\` | 前端静态资源目录；`pnpm dev` 设为 `apps/web/dist`；若目录中无 `index.html`，后端只提供接口、文件链接与 `/robots.txt` |
| `LA_MANAGER_DEV_API` | `http://127.0.0.1:8080` | Vite 开发服务器代理后端接口与文件链接的目标地址 |
| `LA_MANAGER_VERSION` | `0.0.0` | `pnpm build:deb` 写入包元数据与文件名、`pnpm build:windows` 写入 zip 文件名和顶层目录名的版本号，格式须为 `X.Y.Z` |
| `LC_ALL` / `LC_MESSAGES` / `LANG` | 回退英语 | 控制 `passwd` 子命令输出语言与 deb 首次安装提示语言（支持 `zh`、`ja`，其余回退 `en`；`postinst` 在三者均为空时再读取 `/etc/default/locale`） |

### 命令行子命令

可执行文件与后端入口（`apps/server/src/main.ts`）的用法是 `la-manager [-c <配置文件>] [passwd]`。`-c` 可以写在子命令前后，相对路径按当前目录换算；配置文件里 `server.dataDir` 和 `[[roots]].path` 的相对路径按配置文件所在目录换算。默认路径和关闭信号由 `apps/server/src/platform/` 按操作系统给出。

- 无子命令：校验配置文件、初始化路径沙箱、清理上次运行遗留的未完成上传临时文件后，启动 HTTP 服务。Linux 上收到 `SIGINT` / `SIGTERM`、Windows 上收到 `SIGINT`（Ctrl+C）/ `SIGBREAK`（Ctrl+Break）/ `SIGHUP`（关闭控制台窗口）时正常关闭。Windows 上启动失败且标准输入是终端时，打印报错后等待回车再退出。
- `passwd`：先完整校验配置文件，再读取新密码并将 scrypt 哈希写入 `[auth].passwordHash`。标准输入为终端时隐藏回显并要求两次输入一致；非终端（如管道）时读取第一行。更新密码会使既有登录会话全部失效，需重启服务生效。
- 未知的子命令或选项：输出错误到标准错误并以退出码 `2` 退出。

### 配置文件与数据目录

- 全部配置键名、格式与默认值由 `apps/server/src/config/schema.ts` 校验，完整键清单见 [config.example.toml](../config.example.toml)。修改配置结构时须同步更新 `config.example.toml`；按项目约定，`config.example.toml` 不写说明性注释，仅注释掉无默认值的可选键（`server.publicUrl`、`upload.maxFileSizeMiB`）。
- 后端只在启动时读取一次配置文件。修改 `dev.local/config.toml`、`/etc/la-manager/config.toml` 或执行 `passwd` 后，必须重启服务才生效。
- `server.dataDir` 存放自动生成的 32 字节密钥文件 `session.key` 与 `download-link.key`。在界面触发“作废全部下载链接”会重新生成 `download-link.key`；删除 `session.key` 会在下次启动时重建并使现有会话失效。
- `server.listen` 使用 `unix:/绝对路径` 时，后端以 `0666` 权限创建套接字，供运行反向代理的系统用户直接连接。Windows 上只能监听 TCP 地址，写 `unix:` 时配置校验失败。

## 构建与打包

### 构建产物与可执行文件

| 命令 | 产物 | 说明 |
| --- | --- | --- |
| `pnpm build` | `apps/server/out/la-manager.mjs`、`apps/web/dist/` | 后端通过 esbuild 打成单文件 ESM（目标 `node22`）；前端通过 Vite 构建，并将 `pdfjs-dist` 的 `cmaps`、`standard_fonts`、`wasm`、`iccs` 复制到 `assets/pdfjs-<版本>/` |
| `pnpm build:executable` | `apps/server/out/la-manager` | 先构建 `la-manager.mjs`，再用 `@yao-pkg/pkg` 打成内嵌 Node 24 的 `linux-x64` 可执行文件 |
| `pnpm build:executable:win` | `apps/server/out/la-manager.exe` | 同上，目标为 `win-x64`；默认读取可执行文件所在目录的 `config.toml` 和 `web\` |
| `pnpm build:deb` | `release/la-manager-<版本>-linux-amd64.deb` | 先构建前后端与可执行文件，再由 [scripts/build-deb.mjs](../scripts/build-deb.mjs) 通过 `dpkg-deb` 打包 |
| `pnpm build:windows` | `release/la-manager-<版本>-windows-x64.zip` | 先构建前后端与 `la-manager.exe`，再由 [scripts/build-windows-zip.mjs](../scripts/build-windows-zip.mjs) 压缩；只用 Node 自带的 `zlib`，Linux、Windows 上都能打包 |

单独运行构建产物时示例：

```bash
LA_MANAGER_CONFIG=./dev.local/config.toml LA_MANAGER_WEB_DIR=./apps/web/dist node apps/server/out/la-manager.mjs
LA_MANAGER_CONFIG=./dev.local/config.toml LA_MANAGER_WEB_DIR=./apps/web/dist ./apps/server/out/la-manager
```

关于 `@yao-pkg/pkg` 可执行文件：

- 打包参数固定使用 `--no-bytecode --public`（源码形式打包）：在 Node 24 基础二进制上使用 V8 字节码会在生成错误堆栈时崩溃。
- 两个目标都可以在任一系统上交叉打包。每个目标首次打包时，`pkg-fetch` 会从 GitHub 下载对应的 Node 24 基础二进制（约 75 MB 至 95 MB）并缓存在 `~/.pkg-cache/`。
- 内嵌 Node 仅包含英文区域数据，因此后端代码不能依赖系统区域数据的排序或日期格式化接口；显示排序和日期格式由前端固定处理。
- 可执行文件要求目标系统具备 `glibc >= 2.28`（deb 包在 `ubuntu-22.04` 构建，兼容 Debian 12 及以上、Ubuntu 22.04 及以上）。

### deb 包结构与安装布局

[scripts/build-deb.mjs](../scripts/build-deb.mjs) 在打包阶段统一规范文件权限，不依赖仓库中的文件权限位：

| 安装路径 | 内容与权限 |
| --- | --- |
| `/usr/lib/la-manager/la-manager` | 内嵌 Node 24 的可执行文件（`0755`） |
| `/usr/lib/la-manager/web/` | 前端构建产物（目录 `0755`，文件 `0644`） |
| `/usr/bin/la-manager` | 指向 `/usr/lib/la-manager/la-manager` 的符号链接，供命令行调用 `passwd` |
| `/etc/la-manager/config.toml` | `conffile`，初始内容来自 `config.example.toml`（安装后属主 `root:la-manager`，权限 `0640`） |
| `/usr/lib/systemd/system/la-manager.service` | systemd 服务单元（`0644`） |
| `/usr/share/doc/la-manager/copyright` | `LICENSE` 全文（`0644`） |

systemd 单元 [la-manager.service](../packaging/deb/la-manager.service) 以系统用户 `la-manager` 运行，并启用了 `NoNewPrivileges=yes`、`ProtectSystem=strict`、`PrivateTmp=yes`、`RuntimeDirectory=la-manager`（对应 `/run/la-manager/`）和 `StateDirectory=la-manager`（对应 `/var/lib/la-manager/`）。单元默认仅配置 `ReadWritePaths=/srv/files`，若根目录位于其他路径，需通过 `sudo systemctl edit la-manager` 添加 drop-in 配置。

### 安装、升级与卸载行为

维护脚本（[postinst](../packaging/deb/postinst)、[prerm](../packaging/deb/prerm)、[postrm](../packaging/deb/postrm)）使用 POSIX `sh` 编写，行为如下：

| 阶段 | 行为 |
| --- | --- |
| 首次安装 | 创建系统用户与组 `la-manager`（`/usr/sbin/nologin`），设置配置权限为 `root:la-manager` `0640`；若 `/srv/files` 不存在则创建（`la-manager:la-manager` `0750`）；启用 `la-manager.service` 但不自动启动，待设置密码与根目录后手动启动 |
| 升级 | 保留已修改的 `/etc/la-manager/config.toml`；若 `/srv/files` 不存在则不重建；仅重启此前正在运行的服务，保持手动停用或禁用状态不变 |
| `apt remove` | 停止并屏蔽 `la-manager.service`，保留配置文件、数据目录与根目录 |
| `apt purge` | 清理单元启用状态，删除 `/etc/la-manager` 与 `/var/lib/la-manager` 并尝试删除用户和组 `la-manager`；**所有根目录（包括 `/srv/files`）中的用户文件均保留不删** |

在基于 Debian 12 / 13 的 Docker 容器中以 systemd（PID 1）做 deb 包安装验收时，基础镜像自带的 `/usr/sbin/policy-rc.d` 会拦截维护脚本中的服务启停操作，验收前需先删除该文件。

### Windows zip 结构

zip 里只有一个顶层目录 `la-manager-<版本>\`，解压后即可运行，布局和默认路径见 [ADR-0008](../.project-memory/decisions/ADR-0008-windows-portable-build.md) 第 2 节：

| 路径 | 内容 |
| --- | --- |
| `la-manager.exe` | 内嵌 Node 24 的可执行文件，默认读取同目录的 `config.toml` 和 `web\` |
| `web\` | 前端构建产物 |
| `config.toml` | 来自 [packaging/windows/config.toml](../packaging/windows/config.toml)：监听 `127.0.0.1:18756`，`dataDir` 和根目录用相对路径 `data`、`files`，开启 `allowHttpLogin`，另外排除 Windows 的系统文件 |
| `files\` | 默认根目录，空文件夹 |
| `LICENSE.txt` | `LICENSE` 全文 |

`data\` 在首次启动时创建，不在 zip 里。修改配置结构时，`config.example.toml` 和 `packaging/windows/config.toml` 要一起改。

## CI 与发布流程

### 日常 CI

[ci.yml](../.github/workflows/ci.yml) 在任意分支推送与 PR 时运行（Node 24、`pnpm install --frozen-lockfile`），不保留构建产物：`ubuntu-22.04` 上依次执行 `pnpm check` 和 `pnpm test`，`windows-latest` 上执行 `pnpm test`，只适用于 Windows 的路径沙箱用例在这里运行。

### 版本号与发布步骤

- **版本约定**：各 `package.json` 中的 `version` 固定为 `0.0.0`，deb 包和 zip 的版本号取自 Git tag `vX.Y.Z`（去掉前缀 `v`）；本地不设 `LA_MANAGER_VERSION` 时产出 `0.0.0` 版本。
- **发布分支**：仅从 `master` 分支发布，补丁版本也在 `master` 修复后打 tag，不单独维护发布分支。
- **第三方 Action**：工作流中的第三方 Action 固定到完整 commit SHA 并附版本注释；升级时须同步修改两个工作流文件。

发布步骤：

1. 在本地完成 CI 未覆盖的检查（如更新或发布前的 deb 安装、启停与卸载验收，见[验收标准](../.project-memory/testing/acceptance.md)）。
2. 取得维护者对目标 tag 名的同意后，在 `master` 最新提交上创建附注 tag 并**原子推送** `master` 与 tag（若单独推送 tag 或 tag 不在 `origin/master` 上，发布工作流会在前置校验失败）：

   ```bash
   git tag -a v<版本号> -m "<版本号>"
   git push --atomic origin master v<版本号>
   ```

3. 推送 `vX.Y.Z` tag 触发 [release.yml](../.github/workflows/release.yml)：先复用 `ci.yml` 跑检查与测试，校验提交在 `origin/master` 上后在 `ubuntu-22.04` 构建 `release/la-manager-<版本号>-linux-amd64.deb` 和交叉打包的 `release/la-manager-<版本号>-windows-x64.zip`，并创建**草稿 GitHub Release**。草稿的说明由 GitHub 自动生成，带有与上一个 Release 比较的 Full Changelog 链接。
4. 在草稿 Release 页面补充发布说明后正式发布。

## 代码检查与依赖管理

### 依赖版本与安装策略

- **依赖安全策略**：[.npmrc](../.npmrc) 开启 `save-exact=true`、`engine-strict=true` 与 `strict-peer-dependencies=true`；[pnpm-workspace.yaml](../pnpm-workspace.yaml) 配置 `minimumReleaseAge: 4320`（只解析发布满 3 天的版本，紧急安全修复可临时加入 `minimumReleaseAgeExclude`，升级后删除）及 `ignoredOptionalDependencies: ['@napi-rs/canvas']`（跳过 `pdfjs-dist` 仅在 Node 渲染 PDF 时用到的原生可选依赖）。
- **版本写法**：`dependencies`、`peerDependencies` 与 `pnpm-workspace.yaml` 的 `catalog`（当前管理 `zod`）必须写精确版本或 `catalog:` / `workspace:*`；`devDependencies` 写 `^` 范围（与 `peerDependencies` 同名时须保持一致）。该规则由 [scripts/check-dependency-specs.mjs](../scripts/check-dependency-specs.mjs) 检查；新增工作区包时须将其路径加入该脚本的 `PACKAGES`。
- **运行时依赖约束**：不引入需要本地编译的原生模块；新增运行时依赖前须核对许可证与 AGPL-3.0 兼容；`@types/node` 主版本保持跟随内嵌 Node 24。

### 编码规范与模块边界

完整规则见[编码约定](../.project-memory/standards/coding.md)与 [eslint.config.mjs](../eslint.config.mjs)，以下约束在 `pnpm check` 中自动检查：

- **格式与文本检查**：TS / JS 使用无分号、单引号、行宽 100、多行尾逗号（[.prettierrc.json](../.prettierrc.json)）；全部 Markdown 在 [.prettierignore](../.prettierignore) 中排除，由人工排版，并由 [scripts/check-text.mjs](../scripts/check-text.mjs) 检查 UTF-8 无 BOM、LF 换行、无控制字符与替换字符。
- **TypeScript 与 JSDoc**：使用命名导出（仅 `eslint.config.mjs` 与 `vite.config.ts` 允许默认导出）；模块外可见的函数、类、公共方法、类型和导出常量须写 JSDoc 注释；布尔变量/参数/字段遵循前缀规则；`apps/server` 与 `apps/shared` 的日期和时长统一用 Unix 毫秒时间戳（`Ms` 结尾）。
- **模块边界**：
  - `apps/shared/src/` 禁用 Node API、React 与 DOM。
  - `apps/server` 与 `apps/web` 互不导入对方源码，仅通过 `apps/shared` 共用代码。
  - `apps/server/src/` 中除 `sandbox/`、`config/`、`data-dir/`、`frontend/` 外禁止直接导入 `node:fs`；新增含非用户输入路径的例外目录时，须在 `eslint.config.mjs` 登记并写明原因。
- **界面文案与样式**：界面文字须经 `apps/web/src/i18n/messages/` 的文案键取用，`zh.ts` 为基准类型，`ja.ts`、`en.ts` 缺键时类型检查报错；颜色、阴影与圆角统一定义在 `apps/web/src/styles/theme.css`。

## 常见问题

**`pnpm install` 报错找不到刚发布的新版本**  
`pnpm-workspace.yaml` 设置了 `minimumReleaseAge: 4320`（3 天）。如需立即安装安全修复版本，可将其临时加入 `minimumReleaseAgeExclude`，完成更新后再移除。

**`pnpm build:executable` 首次运行卡住或离线失败**  
`@yao-pkg/pkg` 首次打包需从 GitHub 下载约 75 MB 的 Node 24 基础二进制到 `~/.pkg-cache/`，在联网环境完成一次下载后即可离线复用缓存。

**运行 `pnpm dev:passwd` 或修改 `dev.local/config.toml` 后登录仍然失败**  
后端仅在启动时读取一次配置文件，更新密码哈希或修改任何配置项后须重启 `pnpm dev`。

**访问 `http://127.0.0.1:8080` 看不到最新的前端界面或返回 404**  
后端只在启动时检查一次 `apps/web/dist/index.html`。日常前端开发请访问 Vite 地址 `http://localhost:5173`；如需通过 `8080` 验证生产构建产物，执行 `pnpm build` 后重启 `pnpm dev`。

**`pnpm check` 报 `node:fs` 导入受限、缺失 JSDoc 或命名规范错误**  
确认未在 `apps/server/src/sandbox/` 之外的业务逻辑中直接调用文件系统接口，并检查新增导出符号的 JSDoc 与布尔命名；格式与部分 lint 问题可先运行 `pnpm format` 自动修复。

**在 Docker 容器中验收 deb 包时 `systemctl` 无法启停服务**  
Debian / Ubuntu 容器镜像自带 `/usr/sbin/policy-rc.d` 会阻止维护脚本启停服务，测试安装和升级前需先删除该文件。
