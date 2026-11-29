---
doc_type: api-contracts
status: draft
updated: 2026-11-29
tags: [接口]
---

# 接口

路径常量和请求、响应的 zod schema 在 `apps/shared/src/api/`。出错时响应体为 `{ code, retryAfterSeconds? }`，错误码见 `errorCodeSchema`；时间一律是 Unix 毫秒时间戳。`visitor.allowIndexing` 关闭时所有响应带 `X-Robots-Tag: noindex`。服务进程没有权限读写文件时返回 403 `PERMISSION_DENIED`；文件被其他程序占用（`EBUSY`，Windows 上常见）时返回 409 `ENTRY_BUSY`；复制符号链接而服务进程不能在目标位置创建链接时返回 403 `SYMLINK_NOT_PERMITTED`。条目名称在服务所在系统上不合法（如 Windows 上含 `:`、`?` 或是设备名）时返回 400 `INVALID_NAME`，前端照 Windows 资源管理器的提示列出不能用的字符；其他路径写法错误返回 400 `INVALID_REQUEST`。读取文本属于权限矩阵的“列目录、预览”操作，访客只能读取公开根目录；新建、改名、移动、复制、删除、保存文本和上传属于“写入”操作，打包下载属于“打包下载”操作，回收站接口属于“回收站”操作，访客都返回 401。

| 接口 | 输入 | 输出 | 错误 | 兼容性要求 |
| --- | --- | --- | --- | --- |
| `GET /api/health` | 无 | `{ status: "ok" }` | 无 | 无 |
| `GET /api/session` | 会话 cookie（可选） | 管理员：`{ identity: "admin", username, csrfToken, permissionSettings, isTrashEnabled }`；访客：`{ identity: "visitor", hasPublicRoot, permissionSettings }`。`permissionSettings` 为 `{ allowSearch, allowArchive }`，界面用它和权限矩阵的查询函数决定显示哪些入口；`isTrashEnabled` 为配置 `trash.isEnabled`，关闭时界面删除前先确认 | 无 | 无 |
| `POST /api/session` | `{ username, password, isPersistent }` | 同 `GET /api/session` 的管理员响应，并设置会话 cookie | 400 `INVALID_REQUEST`；401 `INVALID_CREDENTIALS`；409 `PASSWORD_NOT_SET`；429 `LOGIN_RATE_LIMITED`（带 `Retry-After` 头和 `retryAfterSeconds`） | 无 |
| `DELETE /api/session` | 会话 cookie、`x-csrf-token` 头 | 204，删除会话 cookie | 403 `CSRF_REJECTED` | 无 |
| 所有写接口 | `x-csrf-token` 头 | 各接口自定 | 访客 401 `UNAUTHORIZED`；管理员缺少或带错 token 时 403 `CSRF_REJECTED` | 无 |
| `GET /api/roots` | 无 | `{ roots: [{ name, isPublic }] }`，只含当前身份能浏览的根目录 | 无 | 无 |
| `GET /api/roots/:root/entries` | `path`（查询参数，相对根目录，默认根目录本身） | `{ entries: [{ name, kind, isSymlink, size, modifiedAtMs }] }`，不排序 | 404 `NOT_FOUND`（不存在、被排除、无权访问）；400 `INVALID_REQUEST`、`NOT_A_DIRECTORY` | 无 |
| `GET /api/roots/:root/search` | `path`、`query`（查询参数；文件名包含 `query`，不区分大小写） | `{ results: [{ path, name, kind, isSymlink, size, modifiedAtMs }], isTruncated }`，不排序 | 同列目录；访客未开 `visitor.allowSearch` 时 401；访客超频 429 `RATE_LIMITED` | 无 |
| `POST /api/roots/:root/entries` | `{ path, name, kind: "file" \| "directory" }`（`path` 为父文件夹） | 201 `{ entry }` | 409 `ALREADY_EXISTS`；403 `PATH_EXCLUDED`；父文件夹同列目录 | 无 |
| `POST /api/roots/:root/rename` | `{ path, name }` | `{ entry }`；符号链接改名只改链接本身 | 409 `ALREADY_EXISTS`；403 `PATH_EXCLUDED`；条目不存在或被排除时 404 | 无 |
| `POST /api/move` | `{ source: { root, path }, destination: { root, path }, onConflict: "fail" \| "rename" \| "overwrite" }`（`destination.path` 为目标文件夹；`rename` 改用 `name (1).ext` 这样的空闲名称；`overwrite` 先按删除接口的规则删除已有条目） | `{ path, entry }`，`path` 相对目标根目录；符号链接移动链接本身 | 409 `ALREADY_EXISTS`、`CROSS_DEVICE`；400 `TARGET_INSIDE_SOURCE`；403 `PATH_EXCLUDED`；覆盖时另有 400 `SOURCE_INSIDE_TARGET`（被覆盖的条目是源本身或包含源）、409 `CONTAINS_EXCLUDED` | 无 |
| `POST /api/copy` | 同移动 | 同移动；跳过源中被排除的内容和在目标位置命中规则的内容，跳过 FIFO、套接字和设备文件，符号链接复制链接本身 | 同移动，没有 `CROSS_DEVICE`；中途出错时已复制的部分留在目标位置 | 无 |
| `GET /api/roots/:root/text` | `path`（查询参数） | `{ content, version }`；有 BOM 时保留在 `content` 开头 | 413 `FILE_TOO_LARGE`（超过 `editor.maxFileSizeMiB`）；415 `NOT_TEXT`（不是 UTF-8）；400 `NOT_A_FILE` | 无 |
| `PUT /api/roots/:root/text` | `{ path, content, version }` | `{ version }`；原地写入，文件的所有者、权限和硬链接不变 | 409 `FILE_MODIFIED`（`version` 与文件当前内容不符）；413 `FILE_TOO_LARGE` | 无 |
| `POST /api/roots/:root/uploads` | `{ path, name, size, onConflict }`（`path` 为已存在的文件夹；`name` 为文件相对 `path` 的路径，上传文件夹时含子文件夹；`size` 为字节数；`onConflict` 同移动） | 201 `{ id, chunkSizeBytes }`；`name` 里缺少的子文件夹随即新建 | 413 `FILE_TOO_LARGE`（超过 `upload.maxFileSizeMiB`，不写时不限）；403 `PATH_EXCLUDED`（目标文件或要新建的文件夹被排除）；409 `ALREADY_EXISTS`（`onConflict` 为 `fail` 且已有同名条目）；409 `CROSS_DEVICE`（目标文件夹是根目录里挂载的其他文件系统）；`path` 同列目录 | 无 |
| `PUT /api/uploads/:id` | `offset`（查询参数，不大于已收到的字节数）；`Content-Type: application/octet-stream`，请求体为从 `offset` 开始的一块内容，不超过 `chunkSizeBytes` | `{ receivedBytes }`；收齐 `size` 字节时按 `onConflict` 放到目标位置，响应另带 `uploaded: { path, entry }`，这次上传随即结束；重发已收到的范围时覆盖原内容 | 404 `NOT_FOUND`（没有这次上传、已结束、已取消，或超过 `UPLOAD_IDLE_TIMEOUT_MS` 没有收到内容）；409 `UPLOAD_OFFSET_MISMATCH`；409 `UPLOAD_BUSY`（上一块还在写入，稍后重发）；413 `FILE_TOO_LARGE`（这块超过 `chunkSizeBytes` 或超出 `size`）；放到目标位置时同移动的冲突错误，此时这次上传结束 | 无 |
| `DELETE /api/uploads/:id` | 无 | 204，删除已收到的内容 | 404 `NOT_FOUND` | 无 |
| `POST /api/roots/:root/delete` | `{ path, isPermanent }` | 204；回收站开启且 `isPermanent` 不为 true 时移入该根目录的回收站，否则彻底删除；符号链接只删链接本身 | 409 `CONTAINS_EXCLUDED`（文件夹里有被排除的内容）；409 `CROSS_DEVICE`（条目与回收站不在同一个文件系统，可改为彻底删除）；条目不存在或被排除时 404 | 无 |
| `GET /api/roots/:root/trash` | 无 | `{ items: [{ id, path, name, kind, isSymlink, size, modifiedAtMs, deletedAtMs }] }`，`path` 为删除前的路径，不排序 | 无 | 无 |
| `POST /api/roots/:root/trash/restore` | `{ id, onConflict }`（同移动） | `{ path, entry }`；原文件夹不存在时逐级新建 | 404 `NOT_FOUND`（没有这一项）；同移动的冲突错误；403 `PATH_EXCLUDED` | 无 |
| `POST /api/roots/:root/trash/purge` | `{ id }` | 204 | 404 `NOT_FOUND`；409 `CONTAINS_EXCLUDED`（按原路径判断） | 无 |
| `POST /api/roots/:root/trash/empty` | 无 | 204，同时删除记录缺失或损坏的项 | 409 `CONTAINS_EXCLUDED`：有一项按原路径判断含被排除的内容，此时什么都不删 | 无 |
| `GET /api/roots/:root/archive` | `path`（查询参数，文件夹）；`names`（可重复，`path` 里选中的条目名称，不写时打包 `path` 本身） | 不压缩的 zip，`Content-Type: application/zip`，`attachment`，文件名为选中的那一项、多项时为所在文件夹（根目录本身为根目录名）加 `.zip`；文件夹展开为其中全部内容，跳过被排除的内容、FIFO 等特殊文件，以及打包途中被删除或无法读取的文件；文件名按 UTF-8 写入；超过 4 GiB 的文件和超过 65535 项时用 ZIP64；没有 `HEAD` | 访客未开 `visitor.allowArchive` 时 401；访客超频 429 `RATE_LIMITED`；选中的条目不存在或被排除时 404；`path` 同列目录；开始发送后出错时中断连接 | 无 |
| `GET`、`HEAD /f/<根目录名>/<相对路径>` | 可选查询参数 `download`；`Range`、`If-Range`、`If-None-Match` 请求头 | 文件内容；默认 `inline`，带 `download` 或为 HTML、XHTML、XML、SVG 时 `attachment`；响应头 `ETag`、`Last-Modified`、`Accept-Ranges`、`Cache-Control: no-cache`、`Content-Disposition`（`filename` 和 `filename*`）、`X-Content-Type-Options: nosniff`、`Content-Security-Policy: sandbox`；单个范围返回 206，多个范围或写法不对时返回完整文件 | 访客请求私有根目录或被排除的路径 404；416 `RANGE_NOT_SATISFIABLE`（带 `Content-Range: bytes */大小`）；304；400 `NOT_A_FILE` | 地址形式由已发出的直链决定，不能改 |
| `GET`、`HEAD /dl/<token>/<文件名>` | 同直链（没有 `download`） | 同直链，总是 `attachment`；文件名一段只给下载器命名用 | 403 `INVALID_DOWNLOAD_LINK`（签名不符、已过期、已作废或改过密码）；文件已不存在或被排除时 404 | token 格式随签名密钥一起作废，可以改 |
| `POST /api/download-links` | `{ root, paths }` | `{ urls, isTruncated }`；文件夹展开为各级子文件夹里的文件，跳过被排除的内容；公开根目录给直链，私有根目录给有效期 `downloadLinks.ttlHours` 的签名链接；地址前缀用 `server.publicUrl`，没有配置时用 `Host` 头和可信代理的 `X-Forwarded-Proto`；超过 `DOWNLOAD_LINK_LIMIT` 时截断 | 访客 401；路径同列目录 | 无 |
| `POST /api/download-links/revoke` | 无 | 204，轮换签名密钥文件 | 访客 401 | 无 |
| `GET`、`HEAD /assets/<文件>`；其他不在 `/api/`、`/f/`、`/dl/`、`/assets/` 下的地址 | 无 | 前端构建产物：`/assets/` 下的文件带 `Cache-Control: public, max-age=31536000, immutable`；其他地址（如 `/browse/files/docs`）返回 `index.html`，带 `Cache-Control: no-cache` | `/assets/` 下没有这个文件时 404 `NOT_FOUND`；后端没有找到前端文件时所有页面地址 404 | 页面地址由前端路由决定 |
