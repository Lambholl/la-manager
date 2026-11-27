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
- 前端开发服务器在 `http://localhost:5173`，`/api` 请求转给后端。
- 第一次运行时生成 `dev.local/`：`config.toml` 是开发用配置，`files/` 是唯一的根目录，`data/` 是数据目录。这个目录不进 Git，可以随意修改；删掉后下次运行重新生成。

开发配置一开始没有密码，登录前先设置：

```bash
pnpm dev:passwd
```

改密码后重启 `pnpm dev`，新密码才生效。配置文件各键的含义见 `config.example.toml`。

## 检查和测试

| 命令 | 作用 |
| --- | --- |
| `pnpm check` | 依次运行类型检查、ESLint、构建、依赖版本写法检查、文本编码检查和 Prettier，某一步失败即停止 |
| `pnpm format` | 自动修复 ESLint 和 Prettier 能修的问题 |
| `pnpm test` | 运行各包 `test/` 下的 `*.test.mjs` |

## 构建产物

`pnpm build` 生成：

- `apps/server/out/la-manager.mjs`：后端和全部依赖打成的单个文件，用 `LA_MANAGER_CONFIG=<配置文件> node apps/server/out/la-manager.mjs` 运行
- `apps/web/dist/`：前端静态文件
