---
doc_type: architecture
status: active
updated: 2026-11-29
tags: [架构]
---

# 架构总览

## 目录

- [摘要](#摘要)
- [模块](#模块)
- [安装布局](#安装布局)
- [约束](#约束)

## 摘要

本文是目标设计。已实现：后端的全部接口和前端的全部页面；打包与发布（pkg 可执行文件、deb 包、systemd 单元、发布工作流）尚未实现，见[模块状态](../development/module-status.md)。

λ-manager 是一个 Node 进程：Fastify 同时提供 `/api/` 下的 JSON 接口和前端静态文件。前端是 React 单页应用，构建产物随可执行文件一起安装。反向代理把子域名的全部请求转给这个进程，进程监听 Unix socket 或 TCP 地址。

请求处理顺序：可信代理判断（取客户端 IP）→ 身份判断（管理员、访客或签名下载链接）→ 按权限矩阵授权 → CSRF 校验（写操作）→ 接口参数校验（zod）→ 路径沙箱 → 文件系统操作。访客只能读取公开根目录，见 [ADR-0007](../decisions/ADR-0007-permission-matrix-and-file-responses.md)。上传和下载以流的形式在请求和文件之间传递，不在内存里缓存整个文件。

## 模块

| 模块 | 职责 | 边界 |
| --- | --- | --- |
| `apps/shared` | 接口的 zod schema 和类型、错误码、权限矩阵、路径段处理等纯逻辑 | 只用纯 TypeScript，不依赖 React、DOM、Node API |
| `apps/server/src/config` | 读取并校验配置文件：路径依次取命令行 `-c`、环境变量 `LA_MANAGER_CONFIG`、平台层的默认路径；`server.dataDir` 和 `roots[].path` 的相对路径按配置文件所在目录换算；全部配置键和默认值见仓库根目录的 `config.example.toml` | 配置只在启动时读取一次；`passwd` 子命令改写配置文件 |
| `apps/server/src/auth` | 密码校验（scrypt）、加密 cookie 会话、CSRF、登录限流和失败日志、身份判断、按权限矩阵授权、下载链接签名与校验 | 见 [ADR-0004](../decisions/ADR-0004-single-user-auth-without-database.md) |
| `apps/server/src/sandbox` | 路径沙箱：把“根目录名 + 相对路径”解析成真实路径，确认在根目录内且不命中排除规则（REQ-015） | 唯一允许用用户输入的路径调用 `node:fs` 的模块；见 [ADR-0006](../decisions/ADR-0006-file-access-boundary.md) |
| `apps/server/src/files` | 列目录、上传、下载、复制、移动、回收站、打包下载 | 文件路径只从路径沙箱取得 |
| `apps/server/src/routes` | HTTP 路由，组合上面各模块 | 只返回错误码和参数，不返回界面文字 |
| `apps/server/src/platform` | 与操作系统相关的值：默认配置文件和前端目录、关闭信号、能否监听 Unix socket、启动失败时是否等待回车；Linux（`linux.ts`）和 Windows（`win32.ts`）两份实现，`index.ts` 按 `process.platform` 选出。路径沙箱的 Windows 规则需要的值（`O_NOFOLLOW`、条目名称校验、内部目录名比较）由 WP-022 加入 | 只放值和纯函数，不对用户路径调用 `node:fs`，这类分支留在路径沙箱；其他模块不直接判断 `process.platform` |
| `apps/web` | React 界面：主题、文件列表、预览、编辑器、语言包 | 只通过 `/api/` 与后端通信；见 [ADR-0003](../decisions/ADR-0003-ui-headless-components-and-editor.md) |

## 安装布局

deb 包安装后的位置，见 [ADR-0005](../decisions/ADR-0005-deb-packaging-with-embedded-node.md)：

| 路径 | 内容 |
| --- | --- |
| `/usr/lib/la-manager/la-manager` | 内嵌 Node 的可执行文件 |
| `/usr/lib/la-manager/web/` | 前端构建产物 |
| `/usr/bin/la-manager` | 指向可执行文件的符号链接，提供 `passwd` 等子命令 |
| `/etc/la-manager/config.toml` | 配置文件，deb conffile，属主 `root:la-manager`，权限 0640 |
| `/var/lib/la-manager/` | 会话密钥、下载链接签名密钥等运行数据，属主 `la-manager` |
| `/usr/lib/systemd/system/la-manager.service` | systemd 单元，以 `la-manager` 用户运行 |
| `/run/la-manager/` | Unix socket 所在目录，由 systemd 的 `RuntimeDirectory` 创建；socket 对所有用户可读写，反向代理以自己的用户连接 |
| `/srv/files/` | 默认根目录，首次安装时创建，属主 `la-manager`；卸载和 purge 都不删除 |
| `/usr/share/doc/la-manager/copyright` | 许可证全文 |

Windows 便携版的 zip 布局和默认路径见 [ADR-0008](../decisions/ADR-0008-windows-portable-build.md) 第 2 节。

## 约束

| 约束 | 原因 | 相关决定 |
| --- | --- | --- |
| 带用户输入路径的文件系统访问只经过 `apps/server/src/sandbox` | 越界检查集中在一处，便于测试和审查 | [ADR-0006](../decisions/ADR-0006-file-access-boundary.md) |
| 后端不用依赖区域数据的接口；显示用的排序和日期格式化在前端 | 内嵌 Node 只带英文区域数据 | [ADR-0005](../decisions/ADR-0005-deb-packaging-with-embedded-node.md) |
| 后端错误以错误码返回，前端按文案键翻译 | 三种界面语言只维护在前端 | [ADR-0003](../decisions/ADR-0003-ui-headless-components-and-editor.md) |
| 返回原始文件内容的响应都带 `nosniff` 和 `CSP: sandbox`，HTML、SVG、XML 以附件返回 | 用户文件与管理界面同源，文件里的脚本不能以本站身份运行 | [ADR-0007](../decisions/ADR-0007-permission-matrix-and-file-responses.md) |
| 只从可信代理的请求读取 `X-Forwarded-*` | 防止伪造客户端 IP 绕过登录限流 | [ADR-0004](../decisions/ADR-0004-single-user-auth-without-database.md) |
