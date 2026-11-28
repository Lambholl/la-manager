---
doc_type: implementation-notes
status: active
updated: 2026-11-28
tags: [实现]
---

# 实现要点

记录读代码不容易看出、改代码时必须知道的实现结论。

| 主题 | 结论 | 原因 | 相关文件 |
| --- | --- | --- | --- |
| 后端开发运行 | `pnpm dev` 用 Node 的类型擦除直接运行 `apps/server/src/*.ts`，不经过编译；发布时由 esbuild 打包 | 开发时不需要构建步骤 | `apps/server/package.json`、`apps/server/scripts/build.mjs` |
| 只用可擦除的 TypeScript 语法 | `tsconfig.base.json` 开启 `erasableSyntaxOnly`：不能用 `enum`、`namespace`、构造函数参数属性；导入写 `.ts` 扩展名 | Node 的类型擦除只删除类型，不转换语法 | `tsconfig.base.json` |
| esbuild 产物里的 `require` | 打包结果顶部用 `createRequire` 定义 `require` | ESM 产物里打包进来的 CommonJS 依赖会调用 `require` | `apps/server/scripts/build.mjs` |
| 依赖的最短发布时间 | 新增或升级依赖时，若最新版本发布不满 3 天，`pnpm install` 直接报错；精确版本要选发布满 3 天的版本 | `pnpm-workspace.yaml` 的 `minimumReleaseAge` | `pnpm-workspace.yaml` |
| 排除规则的匹配 | 交给 `ignore` 的路径是相对根目录的 POSIX 路径，文件夹末尾加 `/`，否则以 `/` 结尾的规则不匹配文件夹；父文件夹被排除后，`!` 不能重新包含其中的内容；`.la-trash` 在调用 `ignore` 之前单独判断 | `ignore` 的语义与 Git 一致，按路径字符串判断，不访问文件系统 | `apps/server/src/sandbox/exclusion.ts` |
| 真实路径的排除检查 | 根目录相互嵌套时，真实路径归属最深的根目录，按这个根目录的规则检查排除；解析结果不带真实路径所在的根目录，授权只看请求的根目录 | 排除规则按离文件最近的根目录生效 | `apps/server/src/sandbox/sandbox.ts` |
| `O_NOFOLLOW` 的范围 | `openForRead` 用 `O_NOFOLLOW` 打开解析出的真实路径，只防最后一级在解析之后被换成符号链接；中间的文件夹在两次检查之间被换掉时防不住 | 不引入原生模块就拿不到 `openat` 逐级打开 | `apps/server/src/sandbox/sandbox.ts` |
| 认证在解析请求体之前完成 | 身份、授权和 CSRF 检查放在 Fastify 的 `onRequest` 钩子里；未匹配路由的请求没有操作声明，跳过检查，由 404 处理函数响应 | 未登录的上传请求不应先被读完 | `apps/server/src/auth/auth-hooks.ts` |
| 路由的操作声明 | `onRoute` 钩子在注册时检查 `config.operation`，没有声明的路由让启动失败；Fastify 自动生成的 HEAD 路由沿用 GET 的配置 | 漏声明会让路由绕过授权 | `apps/server/src/auth/auth-hooks.ts` |
| 客户端 IP 自己算 | 不用 Fastify 的 `trustProxy`：经 Unix socket 连接时 Fastify 拿不到对端地址，`request.ip` 为空 | 实测 | `apps/server/src/auth/client-ip.ts` |
| scrypt 的内存上限 | 调用时把 `maxmem` 设为参数需要量的两倍；默认的 32 MiB 小于当前参数需要的约 64 MiB | 默认值下 scrypt 直接报错 | `apps/server/src/auth/password.ts` |
| `passwd` 改写配置 | 按行替换 `[auth]` 表的 `passwordHash`，改完按 TOML 读一遍确认；写临时文件再改名，改名前把属主、属组和权限改回原文件的 | 保留注释；以 root 运行时不能让服务用户读不到配置 | `apps/server/src/config/password-hash.ts` |
| 遍历防环 | `Sandbox.walk` 记下已进入文件夹的真实路径，经符号链接回到其中任何一个时只返回链接本身、不再进入 | 根目录里指回上级的链接会让遍历不结束 | `apps/server/src/sandbox/sandbox.ts` |
| 搜索随客户端断开停止 | 搜索路由在响应的 `close` 事件里中止 `walk`；结果达到 `SEARCH_RESULT_LIMIT` 时提前结束 | 大目录树的搜索可能很久，客户端走了不该继续占用磁盘 | `apps/server/src/routes/files.ts` |
| 路由参数用 zod 解析 | 路由不用 Fastify 的 `Params` 泛型声明参数类型，在处理函数里用 `apps/shared` 的 schema 解析 `request.params` | `Params` 键名不符合命名检查；参数照样要在入口校验 | `apps/server/src/routes/parse-input.ts` |
| 文本保存原地写入 | `Sandbox.writeFile` 截断后写入原文件，不写临时文件再改名 | 改名替换会让文件的所有者变成服务用户，并断开硬链接；代价是写入中途断电时文件内容不完整 | `apps/server/src/sandbox/sandbox.ts` |
| 文本版本标识用内容哈希 | 版本是文件内容的 SHA-256，不用修改时间 | 修改时间的精度有限，同一时刻的两次修改分不出来 | `apps/server/src/files/text.ts` |
| 移动前检查目标是否存在 | `Sandbox.move` 先 `lstat` 目标，再 `rename` | `rename` 会直接替换已有的文件；两步之间新出现的同名文件仍会被替换 | `apps/server/src/sandbox/sandbox.ts` |
| 打开文件带 `O_NONBLOCK` | 读写文本前打开文件时加 `O_NONBLOCK`，再确认是普通文件 | 解析后被换成 FIFO 时，不加这个标志打开会一直等待另一端 | `apps/server/src/sandbox/sandbox.ts` |
| 先按请求路径检查上级文件夹的排除 | `Sandbox.resolve` 在访问文件系统前检查上级文件夹是否被排除 | 被排除的文件夹没有读取权限时，访问其中的路径会得到 403 `PERMISSION_DENIED`，与不存在的路径的 404 不同 | `apps/server/src/sandbox/sandbox.ts` |
| 回收站的存储格式 | 每个根目录的 `.la-trash/`（权限 0700）下，每项是文件夹 `<删除时间毫秒>-<随机十六进制>/`，内含记录原路径和删除时间的 `info.json`，以及改名为 `item` 的被删除条目；记录缺失或损坏的项不列出，清空时一并删除 | 原名称可能就是 `info.json`；格式落在用户的根目录里，改格式时要能读旧的项 | `apps/server/src/sandbox/trash.ts` |
| 删除前检查被排除的内容 | 递归检查文件夹里有没有 list 不会返回的条目，不进入符号链接；回收站里的项只按原路径检查 | 删除会销毁用户在界面上看不到的内容；回收站里内容的真实路径都在被排除的 `.la-trash/` 里 | `apps/server/src/sandbox/sandbox.ts` |
| 覆盖前的检查 | 先确认被覆盖的条目不是源本身、不包含源，也不在被移动或复制的文件夹里，再删除它 | 删除之后再失败，被覆盖的条目已经进了回收站 | `apps/server/src/sandbox/sandbox.ts` 的 `assertCanReplace` |
| 文件路由用通配参数并显式注册 HEAD | `/f/` 和 `/dl/` 用 `*` 通配参数自己拆分路径；`GET` 和 `HEAD` 用一个 `app.route` 注册 | Fastify 的命名参数受 `maxParamLength`（默认 100）限制，token 和深层路径会超出；自动生成的 HEAD 路由在没有响应体时把 `Content-Length` 改成 0 | `apps/server/src/routes/downloads.ts` |
| 文件的 ETag | 强 ETag，由文件大小和修改时间（毫秒取整）的十六进制组成 | 不读文件内容就能算出；`If-Range` 只接受强 ETag | `apps/server/src/routes/file-response.ts` |
| 上传的临时文件 | 内容先写进目标文件夹所在根目录（按真实路径取最深的根目录）的 `.la-uploads/<id>`（文件夹权限 0700），收齐后检查目标不存在再 `rename` 到目标位置；临时文件和目标文件夹不在同一个文件系统时开始上传就返回 `CROSS_DEVICE`，所以根目录里挂载的其他文件系统不能上传，需要时把它单独登记成根目录 | 目标位置在内容收齐前不出现，取消或中断不留下不完整的目标文件；`rename` 不能跨文件系统 | `apps/server/src/sandbox/uploads.ts`、`apps/server/src/sandbox/sandbox.ts` |
| 进行中的上传只在内存里 | `UploadManager` 在内存里记录每次上传；超过 `UPLOAD_IDLE_TIMEOUT_MS` 没有收到内容的上传被丢弃，应用关闭时丢弃全部，启动时清空各根目录的 `.la-uploads/` | 不用为上传状态另存文件；服务重启后客户端重新上传 | `apps/server/src/files/uploads.ts`、`apps/server/src/main.ts` |
| 上传内容不经缓存 | `application/octet-stream` 的解析器把请求流原样交给路由，`Sandbox.writeUpload` 边读边按位置写，自己检查块大小上限；Fastify 的 `bodyLimit` 对这种解析器不生效 | 服务进程内存不随文件大小增长 | `apps/server/src/routes/uploads.ts` |
| 客户端中途断开不写错误日志 | 错误处理遇到 `ECONNRESET` 且请求流已中断时直接返回，不写日志 | 取消上传时浏览器会中断正在发送的请求，这是正常操作 | `apps/server/src/app.ts` |
| zip 的写法 | 不压缩（store）；文件的 CRC 和大小写在内容之后的数据描述符里，边读边算；文件名带 UTF-8 标记；另写扩展时间戳字段，DOS 时间按服务器本地时区；开始时文件已达 `ZIP64_LIMIT` 的项从本地头起用 ZIP64，偏移和条目数超出时只在中央目录和结尾记录里用 ZIP64；打包途中文件长过 `ZIP64_LIMIT` 时中断 | 不知道 CRC 就能开始发送；CRC 用 `node:zlib` 的 `crc32`（Node 22.2 起） | `apps/server/src/files/zip.ts` |
| 打包下载的条目 | 选中的条目在发送前逐个解析，出错时整个请求返回错误；之后遍历中每个文件重新经路径沙箱解析再打开，打开失败（已删除、被换成别的类型或命中排除规则、没有权限）时跳过；开始发送后的其他错误只能中断连接 | 响应头发出后不能再改状态码 | `apps/server/src/files/archive.ts`、`apps/server/src/routes/archive.ts` |
| 打包大量小文件慢 | 每个文件要遍历、解析、打开、读取、关闭，约 8 次文件系统调用；在开发虚拟机上约 2 ms 一个文件，7 万个小文件用了约 140 秒 | 时间花在逐个文件的系统调用上，和 zip 写入无关；需要提速时可以预先打开后面的文件 | `apps/server/src/files/archive.ts` |
| 签名密钥绑定密码哈希 | 实际签名用 HMAC(密钥文件, 密码哈希) 算出的密钥 | `passwd` 只改配置文件、不碰数据目录，改密码后重启服务，旧链接即失效 | `apps/server/src/auth/download-links.ts` |
| 主题切换 | 主题变量用 `light-dark()` 写出两种值，`:root` 的 `color-scheme` 为 `light dark` 时跟随系统；`<html data-theme>` 把 `color-scheme` 固定成一种 | 暗色只替换变量值，不用为暗色再写一套选择器 | `apps/web/src/styles/theme.css`、`apps/web/src/theme/theme-preference.ts` |
| 文案参数 | 带参数的文案在 `zh.ts` 里写成带返回类型的函数，`Translate` 按键推出参数；其他语言的同名函数参数必须相同 | 缺参数、多参数在类型检查时报错 | `apps/web/src/i18n/translate.ts` |
| Base UI 组件当作 `render` 元素 | `Button`、`IconButton` 把其余属性和 `ref` 传给 `<button>`，可以放进 Base UI 的 `render`（如 `Menu.Trigger render={<IconButton />}`）；`IconButton` 自己再套一层 `Tooltip.Trigger` | Base UI 通过 `render` 把交互属性合并到元素上 | `apps/web/src/components/` |
| 列表的粘性列标题 | 粘性定位放在列标题的 `rowgroup` 上；`AppShell` 内容区顶部没有内边距 | 粘性元素只在父元素范围内停住，滚动容器顶部的内边距会让滚动的行从列标题上方露出 | `apps/web/src/files/FileList.module.css`、`apps/web/src/layout/AppShell.module.css` |
| 选中条浮在内容区上 | 选中条经 `AppShell` 的 `overlay` 绝对定位在滚动容器外，内容区同时加大底部内边距 | 放进内容区的文档流会在勾选时把列表整体下推；底部内边距让滚到底时最后几行不被盖住，加在末尾不移动可见内容 | `apps/web/src/layout/AppShell.tsx`、`apps/web/src/layout/AppShell.module.css`、`apps/web/src/files/SelectionBar.tsx` |
| 选中条在窄处只留图标 | `AppShell` 的 `overlay` 设了 `container-type: inline-size`，选中条用容器查询在浮层宽度不足 34rem 时把带文字的按钮变成圆形图标按钮，整条保持一行；文字只在视觉上隐藏 | 换行后“更多操作”按钮单独落到第二行；断点按日文文案的宽度取，跟视口宽度无关 | `apps/web/src/files/SelectionBar.module.css`、`apps/web/src/layout/AppShell.module.css` |
| 浏览页地址的解码 | 浏览页从未解码的 `location.pathname`（wouter 的 `usePathname`）逐段 `decodeURIComponent`，不用 wouter 的路由参数 | wouter 匹配前对整个路径做 `decodeURI`，名称里的 `%25` 会先变成 `%`，再逐段解码就错了 | `apps/web/src/routes.ts`、`apps/web/src/App.tsx` |
| 路由里的跳转 | `Redirect` 以目标地址作 `key` | wouter 的 `Switch` 在路由之间复用同一个组件实例，`Redirect` 只在挂载时跳转一次，不加 `key` 时从登录页转到 `/` 后不再转到根目录 | `apps/web/src/App.tsx` |
| 会话失效的发现 | 管理员身份的请求得到 401 或 404 时重新读取会话，变成访客才转到登录页 | 会话失效后后端按访客处理：写操作返回 401，私有根目录返回 404；只看 401 发现不了浏览时的失效 | `apps/web/src/api/api-client.ts`、`apps/web/src/session/SessionProvider.tsx` |
| 文件夹排在文件前面 | `file-table.ts` 的排序状态总以隐藏的 `kind` 列开头，再接选中的列；按大小或时间排序时最后加名称列 | 表格降序时把比较结果整体取反，在比较函数里放文件夹优先会随降序翻到后面；顺序交给表格排，Shift 范围选择才和显示顺序一致 | `apps/web/src/files/file-table.ts` |
| 名称排序 | `compareNames`：连续 ASCII 数字按数值比较，字母用 `toLowerCase` 后比较，其余按 UTF-16 码元；比较相同时再按原文码元比较 | 不用 `localeCompare` 和 `Intl.Collator`，结果不随界面语言和浏览器区域变化 | `apps/web/src/files/compare-names.ts` |
| Shift 范围选择 | 复选框把原生事件传给 `toggleRowSelected`，它按 `{ target: { checked }, shiftKey }` 的形状调用表格的 `getToggleSelectedHandler` | 表格的处理函数从 `event.target.checked` 读新状态；Base UI 的复选框不是原生 input | `apps/web/src/files/file-table.ts`、`apps/web/src/components/Checkbox.tsx` |
| 全选框的半选状态 | 只在没有全部选中时才把 `getIsSomeRowsSelected()` 当作半选 | Table 9 的 `getIsSomeRowsSelected()` 在全部选中时也为 true | `apps/web/src/files/FileList.tsx` |
| 虚拟滚动 | 滚动容器是 `AppShell` 的内容区；行容器上方到滚动容器顶部的距离作 `scrollMargin`，用 `ResizeObserver` 观察滚动容器和行容器的各层祖先后重新计算；只渲染的行上下用内边距撑出全部高度 | 列标题、`..` 和搜索提示在行容器上方，高度会随宽度和内容变化 | `apps/web/src/files/use-virtual-rows.ts`、`apps/web/src/layout/scroll-container-context.ts` |
| 网格的虚拟滚动 | 按行虚拟化；各行用 `grid-template-columns: subgrid` 共用外层网格的列，列数从外层计算后的 `gridTemplateColumns` 数出 | 列数由 CSS 的 `auto-fill` 按宽度决定，JS 不重复写列宽 | `apps/web/src/files/FileGrid.tsx`、`apps/web/src/files/FileGrid.module.css` |
| 右键菜单的目标 | 浏览页在 `pointerdown`、`touchstart` 和 `contextmenu` 的捕获阶段从事件目标找最近的 `data-row-id`，记下后按它生成菜单；按在空白处时菜单只有全选和刷新 | Base UI 的 `ContextMenu` 包住整个视图，不告诉调用方按在哪一行 | `apps/web/src/pages/BrowsePage.tsx` |
| 输入框的焦点和校验失败 | 输入框不画描边，聚焦时在凹陷阴影外叠 `--shadow-focus-glow`；校验失败（`TextField` 的 `isInvalid`）时换成 `--shadow-sunken-invalid`：两道内阴影用 `color-mix()` 混入红色，另加一圈从四边向内渐淡的强调色。`<input>` 用两级选择器 `.input:focus-visible` 去掉全局焦点环 | `base.css` 在组件样式之后加载，同优先级的全局 `:focus-visible` 会盖过组件里的 `outline: none` | `apps/web/src/components/TextField.module.css`、`apps/web/src/styles/theme.css` |
| 顶栏在会话读取前显示 | `TopBar` 直接 `use(sessionContext)`，不用 `useSession`；没有会话时不显示账户菜单 | `SessionProvider` 读取会话时和读取失败时也用 `AppFrame` 显示顶栏，这时 `sessionContext` 为 null，`useSession` 会抛错 | `apps/web/src/layout/TopBar.tsx`、`apps/web/src/session/SessionProvider.tsx` |
| 移动、复制前询问同名 | 先列出目标文件夹，算出哪些条目同名，逐个询问后再按顺序逐个发送；移到原来所在的文件夹时跳过，复制到原来所在的文件夹时直接用 `rename` | 询问在发送前完成，“其余也这样处理”的数量才准确；逐个发送时改名得到的空闲名称不会互相撞上 | `apps/web/src/pages/use-file-operations.tsx` |
| 右键菜单的操作对象 | 右键的条目已选中且选中了多项时，改名以外的操作对全部选中的条目，否则只对这一项 | 和桌面文件管理器一致 | `apps/web/src/pages/BrowsePage.tsx` |
| 改名时选中扩展名之前的部分 | `NameDialog` 经 `Dialog` 的 `initialFocus` 函数先设选区再返回输入框 | 浏览器以脚本聚焦输入框时保留已有选区；在 `focus` 事件里设选区会被覆盖 | `apps/web/src/files/NameDialog.tsx`、`apps/web/src/components/Dialog.tsx` |
| 删除和回收站 | 回收站开启时删除不确认，直接移入回收站，提示里有打开回收站的按钮；彻底删除、回收站关闭时先确认；返回 `CROSS_DEVICE` 的条目另外确认后彻底删除 | 移入回收站可以还原，彻底删除不能 | `apps/web/src/pages/use-file-operations.tsx` |
| 上传进度 | `ApiClient.requestBinary` 用 `XMLHttpRequest` 发送上传的每块内容，块内也能报告进度 | `fetch` 不报告请求体的发送进度 | `apps/web/src/api/api-client.ts` |
| 上传队列 | 队列在 `main.tsx` 创建，经 `UploadProvider` 提供，切换页面时上传继续，还有未完成的上传时关闭页面前由浏览器确认；同时上传 `MAX_PARALLEL_UPLOADS` 个文件；同名在开始上传时以 `fail` 发现，询问一次只问一个，同一批里选了“其余也这样处理”后不再询问；后端返回 `UPLOAD_BUSY` 时等 `UPLOAD_BUSY_RETRY_MS` 后重发 | 上传文件夹时子文件夹里的同名只有开始上传时才知道，不能像移动、复制那样先列出目标文件夹 | `apps/web/src/uploads/upload-queue.ts` |
| 上传文件夹 | 文件选择框带 `webkitdirectory`，文件名取 `webkitRelativePath`；拖入时用 `webkitGetAsEntry` 逐级读出，`readEntries` 要反复调用到返回空数组。只上传文件，空文件夹不会新建 | 浏览器只给出文件；拖放的条目只能在 `drop` 事件处理函数里同步取出 | `apps/web/src/uploads/upload-sources.ts` |
| 逐级新建文件夹的并发 | `ensureDirectories` 新建某一级时遇到已存在就继续，那里如果是文件，下一级或调用方解析目标时得到 `NOT_A_DIRECTORY` | 同时开始上传到同一个新文件夹的多个文件会争着新建同一级，检查和新建之间可能被另一个请求抢先 | `apps/server/src/files/directories.ts` |
| 复制链接 | 管理员经 `POST /api/download-links` 取链接（公开根目录得到直链，私有根目录得到签名链接），访客用当前地址拼直链；写不进剪贴板时在下载链接对话框里显示，选中后手动复制 | 剪贴板接口只在 HTTPS 或本机地址打开时存在，通过局域网 HTTP 地址打开时没有 | `apps/web/src/pages/use-download-actions.tsx`、`apps/web/src/copy-text.ts` |
| 浮层阴影 | `--shadow-popup` 和 `--shadow-modal` 只投暗色阴影，另加一道内侧亮边；凸起控件仍用亮暗两面的阴影 | 向外的亮面阴影盖在别的内容或遮罩上，显成一圈发白的光晕 | `apps/web/src/styles/theme.css` |
| 预览里的 Esc | 预览是受控的 Base UI Dialog；`onOpenChange` 收到 `escape-key` 且事件已被阻止默认行为时不关闭 | CodeMirror 处理了 Esc（关闭搜索面板、补全）时会调用 `preventDefault`，Base UI 在冒泡阶段才收到这个事件；不判断的话关搜索面板会连预览一起关掉 | `apps/web/src/preview/FilePreview.tsx` |
| Markdown 的源码编辑器 | 第一次切到源码时才创建编辑器，之后切回预览只用 `hidden` 隐藏 | `TextEditor` 不受控，只在创建时读内容；每次切换都重建会丢掉修改、撤销记录和光标，从未切到源码的访客也不用加载 CodeMirror | `apps/web/src/preview/FilePreview.tsx` |
| Markdown 的清洗 | markdown-it 开启 `html`，结果由 DOMPurify 清洗，并额外去掉 `<style>`、`style` 属性和表单元素；相对地址按文件所在文件夹解析成 `/f/` 直链，链接在新标签页打开 | 预览插在管理器自己的页面里，样式和表单能盖住或伪装管理器的界面 | `apps/web/src/preview/render-markdown.ts` |
| pdf.js 的数据文件 | `getDocument` 的 `cMapUrl`、`standardFontDataUrl`、`wasmUrl`、`iccUrl` 指向 `/assets/pdfjs-<版本>/`，由 `vite.config.ts` 的插件提供 | 没有 CMap 时用预定义 CMap 的中日韩 PDF 显示不出文字；后端只提供 `/assets/` 下的前端文件，路径带版本号才能长期缓存 | `apps/web/vite.config.ts`、`apps/web/src/preview/PdfViewer.tsx` |
| 悬停提示的层级 | `IconButton` 的提示定位层 `z-index` 高于对话框和预览 | 提示挂在 `body` 末尾，`z-index` 为 auto 时被 `z-index: 31` 的预览盖住 | `apps/web/src/components/Tooltip.module.css` |
| 编辑器的查找替换栏 | `search()` 的 `createPanel` 只返回一个空元素，`TextEditor` 用 `createPortal` 把 `SearchPanel` 渲染进去；面板的 `update` 在文档、选区或查询变化时把最新状态交给 React。输入框的按键先交给 `runScopeHandlers(view, event, 'search-panel')`，查找框带 `main-field` 属性；查找按字面进行（`literal: true`）。预览顶栏在编辑器可见时显示查找按钮，经 `TextEditorHandle.openSearch` 打开查找栏，手机没有快捷键时从这里打开，替换从查找栏左侧的展开按钮打开 | CodeMirror 自带的查找栏是原生复选框和按钮，样式改不成 Neumorphism；Esc 关闭和查找栏已打开时 Ctrl+F 重新聚焦都依赖这两个约定 | `apps/web/src/preview/TextEditor.tsx`、`apps/web/src/preview/SearchPanel.tsx` |
| 开发环境的会话 cookie | `scripts/dev.mjs` 给后端设 `LA_MANAGER_INSECURE_COOKIE=1`，`main.ts` 据此给 `createApp` 传 `isCookieSecure: false`，会话 cookie 不带 `Secure`；其他启动方式默认带 | 浏览器只在 HTTPS 和 localhost 上保存带 `Secure` 的 cookie，手机经局域网 IP 用 HTTP 打开开发服务器时登录成功却拿不到会话 | `apps/server/src/main.ts`、`apps/server/src/app.ts`、`apps/server/src/auth/cookies.ts`、`scripts/dev.mjs` |
| 文件的下载按钮 | 列表和网格里的文件在鼠标悬停或键盘聚焦（`:has(:focus-visible)`）时显示下载按钮，平时透明；列表里按钮浮在名称列右端，不占名称的宽度；`(hover: none)` 的触屏设备不显示，仍用长按菜单下载。网格的复选框同样按 `:focus-visible` 显示 | 下载原来只能从右键菜单进入，比点一下打开预览多一步；每项常驻按钮太杂。触屏没有悬停，透明按钮会被误点。关闭预览后焦点回到被点的名称按钮，按 `:focus-within` 判断时按钮会一直显示 | `apps/web/src/files/FileList.tsx`、`apps/web/src/files/FileGrid.tsx` |
| 编辑器的换行符和 BOM | `TextEditor` 打开时按出现次数多的一种定换行符（LF 或 CRLF），记下开头有没有 BOM；BOM 不放进编辑器，`onChange` 交出的内容按这两项换回。状态栏可以切换换行符和是否带 BOM，切换后内容视为已修改 | CodeMirror 读入时认三种换行，取出时默认一律用 LF，不换回的话保存会把 CRLF 文件整个改成 LF；BOM 留在编辑器里会显示成特殊字符、算进列号。混用两种换行的文件保存后统一成多的一种 | `apps/web/src/preview/TextEditor.tsx` |
| 菜单的层级 | `Menu.module.css` 的定位层 `z-index` 为 35，高于对话框和预览（31），低于提示消息（40） | 菜单会从对话框和全屏预览里打开，层级低时弹在它们下面，看不见也点不到 | `apps/web/src/components/Menu.module.css` |
