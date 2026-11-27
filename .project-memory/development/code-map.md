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
| `apps/shared/src/auth/permissions.ts` | 权限矩阵和查询函数 | 矩阵的改动须经维护者同意；授权只通过这里的查询函数 |
| `apps/shared/src/api/` | 接口路径、请求和响应的 zod schema、错误码 | 错误码改动时同步前端文案映射 |
| `apps/server/src/main.ts` | 后端入口：分派 `passwd` 子命令；读取配置和会话密钥、监听、收到 `SIGINT`/`SIGTERM` 时关闭 | 无 |
| `apps/server/src/auth/` | 身份判断、授权和 CSRF 钩子（`auth-hooks.ts`）、会话 cookie、密码哈希、登录限流、客户端 IP、签名下载链接 | 每个路由在 `config.operation` 声明操作；按根目录授权用 `assertRootAccess` |
| `apps/server/src/routes/` | 各组接口的路由；`file-response.ts` 发送文件内容（条件请求、Range、安全头） | 路由参数用 `apps/shared` 的 schema 校验 |
| `apps/server/src/http-error.ts` | 带状态码和错误码的错误，由 `app.ts` 的错误处理转成响应；路径沙箱的拒绝和文件系统的权限错误在这里换成错误码 | 不存在、被排除、越界和未知根目录必须得到相同的响应 |
| `apps/server/src/files/` | 不碰文件系统的文件操作逻辑：同名冲突的处理和编号名称、按配置选择删除方式、逐级新建文件夹、文本解码和内容版本标识、HTTP Range 解析、Content-Type 和 Content-Disposition、进行中上传的管理（`uploads.ts`）、zip 写入（`zip.ts`）和打包条目的列出（`archive.ts`） | 文件系统访问交给 `Sandbox` |
| `apps/server/src/request-limiter.ts` | 按 IP 限制请求次数（访客搜索，以后的访客打包下载） | 无 |
| `apps/server/src/data-dir/` | 数据目录里的密钥文件：读取或生成，作废下载链接时替换 | 可以导入 `node:fs`（ESLint 登记的例外） |
| `apps/server/src/cli/` | 子命令（`passwd`） | 输出给管理员看的中文 |
| `apps/server/src/app.ts` | 创建 Fastify 实例并注册路由 | 无 |
| `apps/server/src/config/` | 配置文件的结构（zod）、读取，以及 `passwd` 改写 `passwordHash` | 配置键名改动时同步 `config.example.toml`；本目录可以导入 `node:fs`（ESLint 登记的例外） |
| `apps/server/src/sandbox/` | 路径沙箱：根目录名加相对路径解析成真实路径，检查越界和排除规则，列目录、遍历子孙条目，读写文件，新建、移动、复制、删除条目，回收站（存储格式在 `trash.ts`），上传的临时文件（`uploads.ts`） | 根目录内的文件系统访问都经过 `Sandbox`；本目录是 `apps/server/src` 里唯一可以导入 `node:fs` 的业务目录 |
| `apps/server/test/` | 后端长期测试 | 只用系统临时目录里的合成数据 |
| `apps/server/scripts/build.mjs` | 用 esbuild 把后端打成 `apps/server/out/la-manager.mjs` | 无 |
| `apps/web/src/main.tsx` | 前端入口：选择界面语言并挂载 `App` | 无 |
| `apps/web/src/i18n/` | 语言包和翻译函数 | `messages/zh.ts` 是基准，`ja.ts`、`en.ts` 以 `Messages` 类型声明 |
| `apps/web/vite.config.ts` | Vite 配置；开发时把 `/api` 转给本地后端 | 无 |
| `config.example.toml` | 配置文件示例，列出全部配置键和默认值 | 与 `apps/server/src/config/schema.ts` 一致 |
| `scripts/dev.mjs` | `pnpm dev`：首次运行生成 `dev.local/`，同时启动后端和前端开发服务器；`pnpm dev:passwd` 为开发配置设置密码 | 无 |
| `scripts/check-text.mjs`、`scripts/check-dependency-specs.mjs` | `pnpm check` 里的文本编码检查和依赖版本写法检查 | 新增工作区包时把路径加进 `check-dependency-specs.mjs` 的 `PACKAGES` |
| `eslint.config.mjs` | ESLint 规则，含模块边界和 `node:fs` 的导入限制 | 新增可以导入 `node:fs` 的目录时，在文件末尾的模块边界部分登记并写明原因 |
