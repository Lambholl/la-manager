---
doc_type: test-cases
status: active
id_prefix: TC
id_high_water: 26
updated: 2026-11-28
tags: [测试用例]
---

# 测试用例

保留当前需要长期复验的功能场景。已完成且没有后续风险的历史用例、界面细节和一次性实验由 Git 保存，行为变了就更新或删除对应的用例。编号不复用。

| ID | 功能 | 场景 | 验证方式 | 前置条件 | 预期结果 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| TC-001 | 路径沙箱 | 路径穿越和编码绕过 | `pnpm test`（`apps/server/test/sandbox.test.mjs`） | 系统临时目录里的合成根目录 | `..`、`.` 段和空字节被拒绝；百分号编码按字面文件名处理；未知根目录、不存在的路径分别返回对应错误码 | passed |
| TC-002 | 路径沙箱 | 符号链接 | 同上 | 同上 | 指向另一个根目录时按普通文件夹解析；指向所有根目录之外时拒绝，`allowSymlinkOutsideRoot` 开启时允许；解析后文件被换成符号链接时打开失败 | passed |
| TC-003 | 排除规则 | 请求路径和真实路径 | 同上 | 同上 | 被排除的文件夹和其中内容不可访问；经符号链接到达被排除位置时同样拒绝，按目标根目录的规则判断；以 `/` 结尾的规则只排除文件夹；`!` 规则生效；`.la-trash` 始终被排除 | passed |
| TC-004 | 路径沙箱 | 新建位置和列目录 | 同上 | 同上 | 新名称不是单个路径段、命中排除规则或父文件夹经链接在根目录之外时拒绝；列目录隐藏被排除的条目和指向根目录之外的链接，目标不存在的链接列为 other | passed |
| TC-005 | 权限矩阵 | 配置开关和身份 | `pnpm test`（`apps/shared/test/permissions.test.mjs`） | 无 | 访客只能浏览公开根目录；搜索和打包下载跟随 `visitor` 开关；访客不能执行写操作和管理操作 | passed |
| TC-006 | 登录与会话 | 登录、会话有效期和失效 | `pnpm test`（`apps/server/test/auth.test.mjs`） | 内存里的测试配置和随机会话密钥 | cookie 带 `HttpOnly`、`Secure`、`SameSite=Strict`，打开 `allowHttpLogin` 时不带 `Secure`，“保持登录”才带过期时间；密码错误写 `login_failed ip=` 日志；篡改的 cookie、密码哈希变化后和过期的会话视为未登录；使用中续期 | passed |
| TC-007 | 授权与 CSRF | 路由声明、写接口、根目录 | `pnpm test`（`apps/server/test/auth.test.mjs`） | 内存里的测试配置和随机会话密钥 | 没有声明操作的路由注册失败；访客调用写接口 401；管理员写请求缺少或带错 CSRF token 403；访客访问私有和不存在的根目录响应相同的 404 | passed |
| TC-008 | 登录限流 | 按来源和全局 | `pnpm test`（`apps/server/test/auth.test.mjs`） | 内存里的测试配置和随机会话密钥 | 连续失败后 429 并带 `Retry-After`，限制期内正确密码也被拒绝；其他 IP 不受影响；全局上限对所有来源生效；同一 /64 的 IPv6 地址共用计数 | passed |
| TC-009 | 客户端 IP | 可信代理与 Unix socket | 同上 | 无 | 直连地址不可信时忽略 `X-Forwarded-For`；经可信代理时取第一个不可信地址；Unix socket 对端视为可信代理 | passed |
| TC-010 | `passwd` | 改写配置文件 | `pnpm test`（`apps/server/test/passwd.test.mjs`） | 系统临时目录里的合成配置文件 | 只改 `[auth]` 的 `passwordHash`，保留注释和其他表；缺这一项时插入；没有 `[auth]` 时报错；保留原文件权限 | passed |
| TC-011 | 浏览 | 根目录列表和列目录 | `pnpm test`（`apps/server/test/files.test.mjs`） | 系统临时目录里的合成根目录 | 访客只看到公开根目录；列目录不返回被排除的条目；被排除的路径、私有根目录和不存在的路径对访客响应相同的 404，管理员访问被排除的路径同样 404；`..` 返回 400；默认带 `X-Robots-Tag: noindex` | passed |
| TC-012 | 搜索 | 匹配、排除、成环、上限、访客 | `pnpm test`（`apps/server/test/files.test.mjs`） | 系统临时目录里的合成根目录 | 文件名不区分大小写匹配全部子文件夹，跳过被排除的内容；经符号链接成环时能结束；结果超过上限时截断并标记；访客搜索跟随开关、只限公开根目录、按 IP 限频 | passed |
| TC-013 | 文件操作 | 权限、新建、改名 | `pnpm test`（`apps/server/test/file-operations.test.mjs`） | 系统临时目录里的合成根目录 | 访客对文件操作和保存文本得到 401；新建文件和文件夹；同名时 409 且已有文件不变；新名称命中排除规则时 403；改名后只在新名称下存在；符号链接改名只改链接本身 | passed |
| TC-014 | 文件操作 | 移动 | `pnpm test`（`apps/server/test/file-operations.test.mjs`） | 系统临时目录里的合成根目录 | 跨根目录移动文件夹，被排除的内容随之移动；移动到自身里面时 400；同名时 409，`rename` 改用编号名称；目标被排除时 403 且源不变；跨文件系统时 409 `CROSS_DEVICE` 且源不变（系统临时目录和 `/dev/shm` 在同一个文件系统时跳过） | passed |
| TC-015 | 文件操作 | 复制 | `pnpm test`（`apps/server/test/file-operations.test.mjs`） | 系统临时目录里的合成根目录 | 复制文件夹时跳过源和目标位置排除的内容，符号链接复制链接本身；复制到自身里面时 400 且不留下内容；同一文件夹内 `rename` 生成副本 | passed |
| TC-016 | 文本编辑 | 读取、保存、冲突、上限 | `pnpm test`（`apps/server/test/file-operations.test.mjs`） | 系统临时目录里的合成根目录 | 访客能读取公开根目录里的文本，私有根目录 404；保存后 BOM、权限和 inode 不变；读取后文件被修改时保存返回 409 且文件不变；超过 `editor.maxFileSizeMiB` 时读取和保存都返回 413；非 UTF-8 返回 415，文件夹返回 400 | passed |
| TC-017 | 删除 | 回收站、彻底删除、排除、链接、跨文件系统 | `pnpm test`（`apps/server/test/trash.test.mjs`） | 系统临时目录里的合成根目录 | 访客对删除和回收站接口得到 401；回收站开启时移入回收站并记下原路径和删除时间；回收站关闭或 `isPermanent` 时直接删除；文件夹含被排除内容时 409 且不变；符号链接只删链接本身；跨文件系统时 409 `CROSS_DEVICE` 且不留下回收站记录（没有不同的文件系统时跳过） | passed |
| TC-018 | 回收站 | 还原 | `pnpm test`（`apps/server/test/trash.test.mjs`） | 系统临时目录里的合成根目录 | 还原回到原位；原文件夹不存在时逐级重建；原路径被占用时默认 409，`rename` 用编号名称，`overwrite` 把占用的条目移入回收站 | passed |
| TC-019 | 回收站 | 彻底删除和清空 | `pnpm test`（`apps/server/test/trash.test.mjs`） | 系统临时目录里的合成根目录 | 彻底删除只删一项，清空删除全部；id 不是回收站格式（含 `..`）时 404 且回收站之外的文件不受影响；有一项按原路径含被排除内容时清空返回 409 且什么都不删 | passed |
| TC-020 | 文件操作 | 覆盖 | `pnpm test`（`apps/server/test/file-operations.test.mjs`） | 系统临时目录里的合成根目录 | 移动时覆盖同名条目，被覆盖的条目进回收站；被覆盖的条目是源本身或包含源时 400；被覆盖的文件夹含被排除内容时 409，源和目标都不变 | passed |
| TC-021 | 下载 | 直链 | `pnpm test`（`apps/server/test/downloads.test.mjs`） | 系统临时目录里的合成根目录 | 访客下载公开根目录的文件，响应带 ETag、Last-Modified、`nosniff` 和 `CSP: sandbox`；`filename` 和 `filename*` 符合 RFC 6266；HTML 总是附件；访客请求私有根目录或被排除的路径 404，管理员能下载私有根目录的文件；HEAD 只返回响应头 | passed |
| TC-022 | 下载 | Range 和条件请求 | `pnpm test`（`apps/server/test/downloads.test.mjs`） | 系统临时目录里的合成根目录 | 单个范围、后缀范围、开放结尾和越界结尾返回 206；起点越界返回 416 和 `bytes */大小`；写法不对或多个范围返回完整文件；`If-Range` 与 ETag 或日期相同时按范围返回，不同或为弱 ETag 时返回完整文件；`If-None-Match` 返回 304 | passed |
| TC-023 | 下载 | 签名下载链接 | `pnpm test`（`apps/server/test/downloads.test.mjs`） | 系统临时目录里的合成根目录 | 私有根目录生成签名链接，不登录可下载并续传；文件夹展开且跳过被排除的内容；公开根目录给直链，地址按 `publicUrl` 或可信代理的 `X-Forwarded-Proto` 拼出；签名被篡改或过期时 403；作废和改密码后旧链接 403、新链接可用；下载时重新检查排除规则；访客不能生成或作废 | passed |
| TC-024 | 上传 | 分块上传、上限、排除、同名、取消和中断 | `pnpm test`（`apps/server/test/uploads.test.mjs`） | 系统临时目录里的合成根目录 | 分块收齐后文件出现在目标位置，缺少的子文件夹随即新建，同时开始上传到同一个新文件夹时不误报同名，空文件发送一次空内容后出现；块超过 `chunkSizeBytes` 或超出文件大小时 413，文件超过 `upload.maxFileSizeMiB` 时开始上传就 413；目标文件或文件夹被排除时 403；`fail` 开始时 409，`rename` 用编号名称，`overwrite` 把已有文件移入回收站；取消、中途出错、闲置超时和应用关闭后不留下目标文件和临时文件，中途出错后可从原位置重发；`offset` 超过已收到的字节数时 409；访客 401；跨文件系统时 409 `CROSS_DEVICE`（没有不同的文件系统时跳过） | passed |
| TC-025 | 打包下载 | 内容、命名、排除、权限和限频 | `pnpm test`（`apps/server/test/archive.test.mjs`） | 系统临时目录里的合成根目录；读 zip 的用例需要 `python3`，没有时跳过 | Python `zipfile` 读出的内容和 CRC 正确，含空文件夹和 UTF-8 文件名，跳过被排除的内容和 FIFO；多选时只含选中项；归档按选中项或所在文件夹命名；选中项不存在或被排除时 404；访客未开 `visitor.allowArchive` 时 401，私有根目录 404，超频 429 | passed |
| TC-026 | 打包下载 | ZIP64 | 手动：用 `listArchiveEntries` 和 `writeZip` 把文件夹写成 zip 文件，再用 Python `zipfile`、`unzip -t`、`7z t` 校验 | 稀疏文件做的 4.5 GiB 文件；含 70000 个小文件的文件夹 | 三种实现都读出正确内容且校验通过；打包 4.5 GiB 文件时进程常驻内存约 143 MiB | passed |

状态：`passed`、`partial`（已有证据但仍有场景未覆盖）、`failed`。
