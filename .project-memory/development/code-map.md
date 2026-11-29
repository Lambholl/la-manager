---
doc_type: code-map
status: active
updated: 2026-11-29
tags: [代码地图]
---

# 代码地图

“约定”只写改这个路径时不能破坏的边界。

| 路径 | 作用 | 约定 |
| --- | --- | --- |
| `apps/shared/src/` | 前后端共用的接口 schema、类型和纯逻辑；入口 `index.ts` | 不导入 Node API 和界面库；ESLint 检查 |
| `apps/shared/src/auth/permissions.ts` | 权限矩阵和查询函数 | 矩阵的改动须经维护者同意；授权只通过这里的查询函数 |
| `apps/shared/src/api/` | 接口路径、请求和响应的 zod schema、错误码 | 错误码改动时同步前端文案映射 |
| `apps/server/src/main.ts` | 后端入口：分派 `passwd` 子命令；读取配置和会话密钥、检查前端目录（环境变量 `LA_MANAGER_WEB_DIR`，默认 `/usr/lib/la-manager/web`）、监听、收到 `SIGINT`/`SIGTERM` 时关闭 | 无 |
| `apps/server/src/auth/` | 身份判断、授权和 CSRF 钩子（`auth-hooks.ts`）、会话 cookie、密码哈希、登录限流、客户端 IP、签名下载链接 | 每个路由在 `config.operation` 声明操作；按根目录授权用 `assertRootAccess` |
| `apps/server/src/routes/` | 各组接口的路由；`file-response.ts` 发送文件内容（条件请求、Range、安全头） | 路由参数用 `apps/shared` 的 schema 校验 |
| `apps/server/src/http-error.ts` | 带状态码和错误码的错误，由 `app.ts` 的错误处理转成响应；路径沙箱的拒绝和文件系统的权限错误在这里换成错误码 | 不存在、被排除、越界和未知根目录必须得到相同的响应 |
| `apps/server/src/files/` | 不碰文件系统的文件操作逻辑：同名冲突的处理和编号名称、按配置选择删除方式、逐级新建文件夹、文本解码和内容版本标识、HTTP Range 解析、Content-Type 和 Content-Disposition、进行中上传的管理（`uploads.ts`）、zip 写入（`zip.ts`）和打包条目的列出（`archive.ts`） | 文件系统访问交给 `Sandbox` |
| `apps/server/src/request-limiter.ts` | 按 IP 限制请求次数（访客搜索，以后的访客打包下载） | 无 |
| `apps/server/src/data-dir/` | 数据目录里的密钥文件：读取或生成，作废下载链接时替换 | 可以导入 `node:fs`（ESLint 登记的例外） |
| `apps/server/src/cli/` | 命令行解析（`command-line.ts`：`[-c <配置文件>] [passwd]`）和子命令（`passwd`） | 命令行报错是给管理员看的中文；`passwd` 的提示按 `LC_ALL`、`LANG` 选语言，默认英语 |
| `apps/server/src/platform/` | 与操作系统相关的值：`platform.ts` 定义接口，`linux.ts`、`win32.ts` 两份实现，其他模块从 `index.ts` 导入 `platform` | 只放值和纯函数；Windows 的默认路径按 `process.execPath` 所在目录计算 |
| `apps/server/src/app.ts` | 创建 Fastify 实例并注册路由；给了前端目录时，页面地址回退到 `index.html` | 无 |
| `apps/server/src/frontend/` | 前端构建产物：`/assets/` 下的资源（长期缓存）和页面地址回退的 `index.html`（每次确认新版本） | `/api/`、`/f/`、`/dl/`、`/assets/` 下找不到时仍返回 JSON 404；本目录可以导入 `node:fs`（ESLint 登记的例外） |
| `apps/server/src/config/` | 配置文件的结构（zod）、读取，以及 `passwd` 改写 `passwordHash` | 配置键名改动时同步 `config.example.toml`；本目录可以导入 `node:fs`（ESLint 登记的例外） |
| `apps/server/src/sandbox/` | 路径沙箱：根目录名加相对路径解析成真实路径，检查越界和排除规则，列目录、遍历子孙条目，读写文件，新建、移动、复制、删除条目，回收站（存储格式在 `trash.ts`），上传的临时文件（`uploads.ts`） | 根目录内的文件系统访问都经过 `Sandbox`；Windows 上的规则（名称校验、代替 `O_NOFOLLOW` 的打开方式、8.3 短名、复制链接的类型）按 `platform` 的值分支，见 ADR-0008 第 6 节；本目录是 `apps/server/src` 里唯一可以导入 `node:fs` 的业务目录 |
| `apps/server/test/` | 后端长期测试 | 只用系统临时目录里的合成数据 |
| `apps/server/scripts/build.mjs` | 用 esbuild 把后端打成 `apps/server/out/la-manager.mjs` | 无 |
| `apps/server/scripts/build-executable.mjs` | 用 `@yao-pkg/pkg` 把 `la-manager.mjs` 打成内嵌 Node 24 的 linux-x64 可执行文件 `apps/server/out/la-manager`；入口是 `pnpm build:executable`，会先运行 `build.mjs` | 可执行文件要求 glibc 2.28 及以上 |
| `scripts/build-deb.mjs` | 把可执行文件、前端构建产物、`config.example.toml`、systemd 单元和维护脚本打成 `release/la-manager-<版本>-linux-amd64.deb`；版本取环境变量 `LA_MANAGER_VERSION`（`X.Y.Z`，发布工作流传入 tag 里的版本），不设时为 `0.0.0`；入口是 `pnpm build:deb`，会先构建前后端和可执行文件 | 文件权限在脚本里逐个设置，不依赖仓库里的文件权限 |
| `.github/workflows/ci.yml` | 推送分支和提 PR 时在 `ubuntu-22.04` 上跑 `pnpm check` 和 `pnpm test`；也作为可复用工作流被发布工作流调用 | 升级 action 时同时改提交哈希和后面的版本注释，两个工作流一起改 |
| `scripts/build-windows-zip.mjs` | 把 `la-manager.exe`、前端构建产物、`packaging/windows/config.toml`、空的 `files\` 和 `LICENSE.txt` 放进顶层目录 `la-manager-<版本>\`，压缩成 `release/la-manager-<版本>-windows-x64.zip`；版本同 `build-deb.mjs`；入口是 `pnpm build:windows` | 只用 Node 的 `zlib` 写 zip，不支持 ZIP64，超出上限时报错退出 |
| `.github/workflows/release.yml` | 推送 `vX.Y.Z` tag 时先调用 `ci.yml`，再检查 tag 在 `master` 上、构建 deb 和 Windows zip 并创建草稿 Release，说明用 `--generate-notes` 生成（含 Full Changelog 链接） | 升级 action 时同时改提交哈希和后面的版本注释 |
| `packaging/deb/` | systemd 单元 `la-manager.service`，维护脚本 `postinst`、`prerm`、`postrm` | 维护脚本用 POSIX sh |
| `packaging/windows/config.toml` | Windows zip 自带的配置 | 与 `config.example.toml` 的差异只有 ADR-0008 第 3 节列出的键，改配置结构时两份一起改 |
| `apps/web/src/main.tsx` | 前端入口：读取保存的界面语言和主题并应用到页面，创建接口客户端和上传队列并挂载 `App` | 无 |
| `apps/web/src/App.tsx` | 根组件：提供界面语言、主题、会话、剪贴板（`files/clipboard-context.ts`，切换页面后仍保留）和上传队列；按地址分派页面（wouter） | 没有公开根目录的访客除登录页外都转到登录页；不能管理回收站的身份打开回收站页时转到登录页 |
| `apps/web/src/routes.ts` | 页面地址：`/login`、`/browse/<根目录>/<路径>`、`/trash`，以及登录后回到的 `next` 参数 | 浏览页地址逐段编码、逐段解码；`next` 只接受本站以 `/` 开头的路径 |
| `apps/web/src/api/` | 接口客户端（`api-client.ts`：写请求带 CSRF token，失败抛 `ApiError`）、错误码到文案的映射（`error-message.ts`），文件操作和回收站接口的请求函数（`file-operations.ts`），上传、下载地址、下载链接的请求函数（`transfers.ts`），以及读取和保存文本的请求函数（`text.ts`）；上传内容用 `ApiClient.requestBinary` 发送，可以报告发送进度 | 每个错误码都要有文案，类型检查保证 |
| `apps/web/src/session/` | 读取当前身份和能浏览的根目录，提供登录、退出登录；会话失效时转到登录页 | 读取完成前只显示顶栏和加载提示 |
| `apps/web/src/preferences/` | 界面语言和主题的当前选择及修改函数 | 修改时保存到浏览器本地 |
| `apps/web/src/pages/` | 页面：登录、浏览、回收站、页面不存在；`MainLayout` 是带顶栏和侧栏的页面框架；`use-file-operations.tsx` 提供新建、改名、移动、复制和删除，连同它们的对话框、同名询问和结果提示；`use-download-actions.tsx` 提供下载、打包下载、复制链接和批量下载链接 | 页面发请求，`files/` 等组件只接收数据和回调 |
| `apps/web/src/i18n/` | 语言包、翻译函数（`translate.ts`）、取翻译函数的 `useTranslate`（`translate-context.ts`）和界面语言的保存（`locale-preference.ts`） | `messages/zh.ts` 是基准，`ja.ts`、`en.ts` 以 `Messages` 类型声明；带参数的文案写成函数 |
| `apps/web/src/styles/` | 主题变量（`theme.css`）和全局基础样式（`base.css`） | 颜色、阴影、圆角只在 `theme.css` 定义，每个颜色用 `light-dark()` 同时给出亮色和暗色的值 |
| `apps/web/src/theme/` | 主题选择（跟随系统、亮色、暗色）的读取、保存和应用 | 无 |
| `apps/web/src/components/` | 基础组件：按钮、输入框、复选框、分段选择、菜单（操作菜单和单选菜单 `ChoiceMenu`）、对话框和确认对话框（`ConfirmDialog`）、进度条、提示（可带一个操作按钮）、加载中和加载失败的状态面板（`StatusPanel`）；交互由 Base UI 提供 | 只依赖主题变量和文案键，不含业务逻辑 |
| `apps/web/src/layout/` | 顶栏（`TopBar`：应用名、界面语言和主题菜单、账户菜单 `AccountMenu`，含作废全部下载链接和退出登录）和顶栏下的页面框架（`AppFrame`）、整体布局（`AppShell`，含浮在内容区底部的 `overlay`，内容区的滚动容器经 `scrollContainerContext` 提供）、侧栏、面包屑 | 所有页面都经 `AppFrame` 显示顶栏，包括登录页和会话读取前后的加载、失败页面；窄屏（48rem 以下）侧栏收进抽屉，打开抽屉的按钮在顶栏 |
| `apps/web/src/files/` | 列表和网格共用的表格（`file-table.ts`：排序、选中、以路径标识每一行）、名称比较（`compare-names.ts`）、虚拟滚动（`use-virtual-rows.ts`）、列表和网格视图（含 `..`、空列表提示和文件的悬停下载按钮）、搜索框、文件图标、选中条（`SelectionBar`）、剪贴板条（`ClipboardBar`）、同名冲突对话框、名称输入对话框（`NameDialog`）、选择目标文件夹的对话框（`FolderPickerDialog`）、回收站列表（`TrashList`） | 只接收数据和回调，不发请求 |
| `apps/web/src/transfers/` | 上传面板（`UploadPanel`）、下载链接对话框（`DownloadLinksDialog`） | 只接收数据和回调，不发请求 |
| `apps/web/src/uploads/` | 上传队列（`upload-queue.ts`：外部 store，排队、并行上传、分块发送、取消、同名询问）、提供队列并显示上传面板和同名询问的 `UploadProvider`、把文件选择框和拖放的内容转成上传项（`upload-sources.ts`） | 队列在页面之外，切换页面时上传继续 |
| `apps/web/src/preview/` | 全屏的文件预览（`FilePreview`：按扩展名选预览方式，见 `preview-kind.ts`；保存、冲突询问和放弃修改的确认）、文本编辑器（`TextEditor`）和它的查找替换栏（`SearchPanel`）、Markdown 渲染（`render-markdown.ts`、`MarkdownView`）、PDF 渲染（`PdfViewer`） | 编辑器、Markdown 和 PDF 三个组件经 `React.lazy` 按需加载，各自单独成 chunk |
| `apps/web/src/copy-text.ts` | 写系统剪贴板，失败时返回 false | 只在 HTTPS 或本机地址打开时可用，调用方要准备让用户手动复制 |
| `apps/web/src/format.ts` | 文件大小和时间的显示格式 | 不随界面语言变化 |
| `apps/web/showcase.html`、`apps/web/src/showcase/` | 组件展示页：开发服务器的 `/showcase.html`，用固定数据显示应用布局和各组件的各种状态 | 不进构建产物：`vite build` 只打包 `index.html` |
| `apps/web/vite.config.ts` | Vite 配置；开发服务器监听 `0.0.0.0`，局域网里的设备可以直接打开；开发时把 `/api/`、`/f/`、`/dl/` 转给本地后端；在 `/assets/pdfjs-<版本>/` 下提供 pdf.js 的数据文件（开发时读 node_modules，构建时复制进产物） | 转发时保留 `Host` 头，后端生成的下载链接才指向开发服务器；数据文件路径和 `PdfViewer.tsx` 按 pdfjs-dist 的 `version` 拼出的路径一致 |
| `config.example.toml` | 配置文件示例，列出全部配置键和默认值；没有默认值的可选键（`server.publicUrl`、`upload.maxFileSizeMiB`）注释掉列出，不写说明性注释 | 与 `apps/server/src/config/schema.ts` 一致 |
| `scripts/dev.mjs` | `pnpm dev`：首次运行生成 `dev.local/`，同时启动后端和前端开发服务器，生成的开发配置打开 `allowHttpLogin`；`pnpm dev:passwd` 为开发配置设置密码 | 无 |
| `scripts/seed-dev-files.mjs` | `pnpm dev:seed`：在 `dev.local/files/demo/` 生成演示文件 | 每次运行先删掉整个 `demo/`，只写这个文件夹 |
| `scripts/check-text.mjs`、`scripts/check-dependency-specs.mjs` | `pnpm check` 里的文本编码检查和依赖版本写法检查 | 新增工作区包时把路径加进 `check-dependency-specs.mjs` 的 `PACKAGES` |
| `eslint.config.mjs` | ESLint 规则，含模块边界和 `node:fs` 的导入限制 | 新增可以导入 `node:fs` 的目录时，在文件末尾的模块边界部分登记并写明原因 |
