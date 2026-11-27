---
doc_type: api-contracts
status: draft
updated: 2026-11-27
tags: [接口]
---

# 接口

路径常量和请求、响应的 zod schema 在 `apps/shared/src/api/`。出错时响应体为 `{ code, retryAfterSeconds? }`，错误码见 `errorCodeSchema`；时间一律是 Unix 毫秒时间戳。`visitor.allowIndexing` 关闭时所有响应带 `X-Robots-Tag: noindex`。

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
