---
doc_type: api-contracts
status: draft
updated: 2026-11-27
tags: [接口]
---

# 接口

路径常量和请求、响应的 zod schema 在 `apps/shared/src/api/`。出错时响应体为 `{ code, retryAfterSeconds? }`，错误码见 `errorCodeSchema`；时间一律是 Unix 毫秒时间戳。`visitor.allowIndexing` 关闭时所有响应带 `X-Robots-Tag: noindex`。服务进程没有权限读写文件时返回 403 `PERMISSION_DENIED`。读取文本属于权限矩阵的“列目录、预览”操作，访客只能读取公开根目录；新建、改名、移动、复制和保存文本属于“写入”操作，访客返回 401。

| 接口 | 输入 | 输出 | 错误 | 兼容性要求 |
| --- | --- | --- | --- | --- |
| `GET /api/health` | 无 | `{ status: "ok" }` | 无 | 无 |
| `GET /api/session` | 会话 cookie（可选） | 管理员：`{ identity: "admin", username, csrfToken }`；访客：`{ identity: "visitor", hasPublicRoot }` | 无 | 无 |
| `POST /api/session` | `{ username, password, isPersistent }` | 同 `GET /api/session` 的管理员响应，并设置会话 cookie | 400 `INVALID_REQUEST`；401 `INVALID_CREDENTIALS`；409 `PASSWORD_NOT_SET`；429 `LOGIN_RATE_LIMITED`（带 `Retry-After` 头和 `retryAfterSeconds`） | 无 |
| `DELETE /api/session` | 会话 cookie、`x-csrf-token` 头 | 204，删除会话 cookie | 403 `CSRF_REJECTED` | 无 |
| 所有写接口 | `x-csrf-token` 头 | 各接口自定 | 访客 401 `UNAUTHORIZED`；管理员缺少或带错 token 时 403 `CSRF_REJECTED` | 无 |
| `GET /api/roots` | 无 | `{ roots: [{ name, isPublic }] }`，只含当前身份能浏览的根目录 | 无 | 无 |
| `GET /api/roots/:root/entries` | `path`（查询参数，相对根目录，默认根目录本身） | `{ entries: [{ name, kind, isSymlink, size, modifiedAtMs }] }`，不排序 | 404 `NOT_FOUND`（不存在、被排除、无权访问）；400 `INVALID_REQUEST`、`NOT_A_DIRECTORY` | 无 |
| `GET /api/roots/:root/search` | `path`、`query`（查询参数；文件名包含 `query`，不区分大小写） | `{ results: [{ path, name, kind, isSymlink, size, modifiedAtMs }], isTruncated }`，不排序 | 同列目录；访客未开 `visitor.allowSearch` 时 401；访客超频 429 `RATE_LIMITED` | 无 |
| `POST /api/roots/:root/entries` | `{ path, name, kind: "file" \| "directory" }`（`path` 为父文件夹） | 201 `{ entry }` | 409 `ALREADY_EXISTS`；403 `PATH_EXCLUDED`；父文件夹同列目录 | 无 |
| `POST /api/roots/:root/rename` | `{ path, name }` | `{ entry }`；符号链接改名只改链接本身 | 409 `ALREADY_EXISTS`；403 `PATH_EXCLUDED`；条目不存在或被排除时 404 | 无 |
| `POST /api/move` | `{ source: { root, path }, destination: { root, path }, onConflict: "fail" \| "rename" }`（`destination.path` 为目标文件夹；`rename` 改用 `name (1).ext` 这样的空闲名称） | `{ path, entry }`，`path` 相对目标根目录；符号链接移动链接本身 | 409 `ALREADY_EXISTS`、`CROSS_DEVICE`；400 `TARGET_INSIDE_SOURCE`；403 `PATH_EXCLUDED` | 无 |
| `POST /api/copy` | 同移动 | 同移动；跳过源中被排除的内容和在目标位置命中规则的内容，跳过 FIFO、套接字和设备文件，符号链接复制链接本身 | 同移动，没有 `CROSS_DEVICE`；中途出错时已复制的部分留在目标位置 | 无 |
| `GET /api/roots/:root/text` | `path`（查询参数） | `{ content, version }`；有 BOM 时保留在 `content` 开头 | 413 `FILE_TOO_LARGE`（超过 `editor.maxFileSizeMiB`）；415 `NOT_TEXT`（不是 UTF-8）；400 `NOT_A_FILE` | 无 |
| `PUT /api/roots/:root/text` | `{ path, content, version }` | `{ version }`；原地写入，文件的所有者、权限和硬链接不变 | 409 `FILE_MODIFIED`（`version` 与文件当前内容不符）；413 `FILE_TOO_LARGE` | 无 |
