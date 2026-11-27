---
doc_type: code-map
status: active
updated: 2026-11-27
tags: [代码地图]
---

# 代码地图

“约定”只写改这个路径时不能破坏的边界。

| 路径 | 作用 | 约定 |
| --- | --- | --- |
| `apps/shared/src/` | 前后端共用的接口 schema、类型和纯逻辑；入口 `index.ts` | 不导入 Node API 和界面库；ESLint 检查 |
| `apps/server/src/main.ts` | 后端入口：读取配置、监听、收到 `SIGINT`/`SIGTERM` 时关闭 | 无 |
| `apps/server/src/app.ts` | 创建 Fastify 实例并注册路由 | 无 |
| `apps/server/src/config/` | 配置文件的结构（zod）和读取 | 配置键名改动时同步 `config.example.toml`；本目录可以导入 `node:fs`（ESLint 登记的例外） |
| `apps/server/src/sandbox/` | 路径沙箱：根目录名加相对路径解析成真实路径，检查越界和排除规则，列目录，打开文件 | 根目录内的文件系统访问都经过 `Sandbox`；本目录是 `apps/server/src` 里唯一可以导入 `node:fs` 的业务目录 |
| `apps/server/test/` | 后端长期测试 | 只用系统临时目录里的合成数据 |
| `apps/server/scripts/build.mjs` | 用 esbuild 把后端打成 `apps/server/out/la-manager.mjs` | 无 |
| `apps/web/src/main.tsx` | 前端入口：选择界面语言并挂载 `App` | 无 |
| `apps/web/src/i18n/` | 语言包和翻译函数 | `messages/zh.ts` 是基准，`ja.ts`、`en.ts` 以 `Messages` 类型声明 |
| `apps/web/vite.config.ts` | Vite 配置；开发时把 `/api` 转给本地后端 | 无 |
| `config.example.toml` | 配置文件示例，列出全部配置键和默认值 | 与 `apps/server/src/config/schema.ts` 一致 |
| `scripts/dev.mjs` | `pnpm dev`：首次运行生成 `dev.local/`，同时启动后端和前端开发服务器 | 无 |
| `scripts/check-text.mjs`、`scripts/check-dependency-specs.mjs` | `pnpm check` 里的文本编码检查和依赖版本写法检查 | 新增工作区包时把路径加进 `check-dependency-specs.mjs` 的 `PACKAGES` |
| `eslint.config.mjs` | ESLint 规则，含模块边界和 `node:fs` 的导入限制 | 新增可以导入 `node:fs` 的目录时，在文件末尾的模块边界部分登记并写明原因 |
