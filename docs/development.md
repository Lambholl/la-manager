# 开发指南

本文档面向 λ-manager 的开发者。以下命令均在仓库根目录执行。

## 环境

- Node 22.13 及以上或 24 及以上
- pnpm 10（`package.json` 的 `packageManager` 字段固定了版本；装了更新的 pnpm 时会自动切换到该版本）

```bash
pnpm install
```

新增或升级依赖时，pnpm 只接受发布满 3 天的版本，版本太新时 `pnpm install` 会报错。

## 本地运行

```bash
pnpm dev
```

- 后端监听 `127.0.0.1:8080`，修改源码后自动重启。
- 前端开发服务器在 `http://localhost:5173`，`/api/`、`/f/`、`/dl/` 的请求转给后端。
- 第一次运行时生成 `dev.local/`：`config.toml` 是开发用配置，`files/` 是唯一的根目录，`data/` 是数据目录。这个目录不进 Git，可以随意修改；删掉后下次运行重新生成。

开发配置一开始没有密码，登录前先设置：

```bash
pnpm dev:passwd
```

改密码后重启 `pnpm dev`，新密码才生效。全部配置键和默认值见 `config.example.toml`。

运行过 `pnpm build` 后，后端也在 `http://127.0.0.1:8080` 提供构建好的前端页面，可以检查直接打开或刷新页面地址的情况。前端文件只在后端启动时检查，构建后要重启 `pnpm dev`。

生成演示文件：

```bash
pnpm dev:seed
```

演示文件放在 `dev.local/files/demo/`，包括各种文件类型、中日文和超长文件名、名称里有 `%`、`#`、`?` 的文件夹、空文件夹、上万个文件的文件夹、符号链接和一个 64 MiB 的大文件。每次运行会先删掉整个 `demo/` 再重新生成，不要在里面放自己的文件。

## 组件展示页

`pnpm dev` 运行时打开 `http://localhost:5173/showcase.html`。展示页不需要后端，用固定数据显示应用布局和各组件的各种状态，顶部的控制条可以切换主题、界面语言和文件夹状态。调整样式时在这里看效果；展示页不进构建产物。

## 检查和测试

| 命令 | 作用 |
| --- | --- |
| `pnpm check` | 依次运行类型检查、ESLint、构建、依赖版本写法检查、文本编码检查和 Prettier，某一步失败即停止 |
| `pnpm format` | 自动修复 ESLint 和 Prettier 能修的问题 |
| `pnpm test` | 运行各包 `test/` 下的 `*.test.mjs` |

## 构建产物

`pnpm build` 生成：

- `apps/server/out/la-manager.mjs`：后端和全部依赖打成的单个文件，用 `LA_MANAGER_CONFIG=<配置文件> node apps/server/out/la-manager.mjs` 运行。前端文件默认从 `/usr/lib/la-manager/web/` 读取，用环境变量 `LA_MANAGER_WEB_DIR` 指定别的目录；目录里没有 `index.html` 时只提供接口和文件链接
- `apps/web/dist/`：前端静态文件

`pnpm build:executable` 在 `la-manager.mjs` 之外生成 `apps/server/out/la-manager`：内嵌 Node 24 的 linux-x64 可执行文件，不需要系统 Node，运行方式和环境变量同上。首次打包时从 GitHub 下载约 75 MB 的 Node 基础二进制，缓存在 `~/.pkg-cache/`。

`pnpm build:deb` 依次构建前后端和可执行文件，再生成 `release/la-manager-<版本>-linux-amd64.deb`，版本取环境变量 `LA_MANAGER_VERSION`（写成 `X.Y.Z`），不设时为 `0.0.0`。需要 `dpkg-deb`。
