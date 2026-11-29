---
doc_type: constraints
status: active
updated: 2026-11-29
tags: [约束]
---

# 约束

| 类型 | 约束 | 影响 | 状态 |
| --- | --- | --- | --- |
| 平台 | 目标系统为 Debian 12、13（amd64）；发布包在 `ubuntu-22.04` 上构建 | 可执行文件要求的 glibc 不高于 2.35 | active |
| 平台 | Windows 版支持 Windows 10、Windows Server 2016 及以上的 x64，根目录放在本地 NTFS 卷上；可执行文件在 Linux 上交叉打包，见 [ADR-0008](../decisions/ADR-0008-windows-portable-build.md) | 路径沙箱另有一组 Windows 规则；Windows 上文件权限位不起作用 | active |
| 运行时 | 服务器不需要安装 Node：可执行文件用 `@yao-pkg/pkg` 内嵌 Node，见 [ADR-0005](../decisions/ADR-0005-deb-packaging-with-embedded-node.md) | `@types/node` 主版本跟随内嵌 Node | active |
| 依赖 | 不用需要编译的原生模块（如 argon2、sharp） | pkg 打包和以后支持 Windows、Android 时不必处理原生模块；密码哈希用 `node:crypto` 的 scrypt | active |
| 依赖 | 运行时依赖的许可证必须与 AGPL-3.0 兼容 | 新增依赖前核对许可证 | active |
| 存储 | 不用数据库；账号和设置在配置文件里 | 见 [ADR-0004](../decisions/ADR-0004-single-user-auth-without-database.md) | active |
| 运行环境 | 服务以专用系统用户 `la-manager` 运行，不以 root 运行 | 根目录的读写权限由部署方授予该用户 | active |
| 运行环境 | 放在反向代理后面，挂在子域名的根路径；不支持子路径 | 前端资源和接口都从 `/` 开始，不处理路径前缀 | active |
| 区域 | 后端不用依赖区域数据的接口（`Intl` 的区域格式化、`toLocaleString`、`localeCompare`） | pkg 内嵌的 Node 只带英文区域数据；显示用的排序和格式化在前端做 | active |
| 界面 | 所有界面文字经文案键取用，中文（简体字）、日语、英语三份语言包 | 后端只返回错误码和参数，不返回给人看的文字 | active |
| 许可证 | AGPL-3.0 | 对外提供修改后的服务时须公开源码 | active |
