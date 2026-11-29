---
doc_type: work-packages
status: active
id_prefix: WP
id_high_water: 23
updated: 2026-11-29
tags: [工作包]
---

# 工作包登记

一包承担一个主要能力边界；范围扩大时先拆包并保留原包交接，同一交付物只写在一个包。完成后将结论吸收到对应文档并删除对应行，编号不复用。规则见 `project-memory` 技能“工作包”。本项目每个工作包单独验收和提交。

| ID | 工作包 | 内容与完成标准 | 依赖 | 状态 |
| --- | --- | --- | --- | --- |
| WP-022 | 路径沙箱的 Windows 规则 | ADR-0008 第 6 节全部规则及用例，新增错误码 `ENTRY_BUSY`、`SYMLINK_NOT_PERMITTED` 和三份语言包文案；CI 增加 `windows-latest` 测试任务。现有用例在 Windows 上有 5 个失败（打包下载的 FIFO、符号链接改名和复制、`passwd` 保留权限位、解析后换成符号链接时 `openForRead` 未失败），完成后这些用例在 Windows 上通过或按规则跳过 | 无 | planned |
| WP-023 | Windows zip 发布 | `packaging/windows/config.toml`、`scripts/build-windows-zip.mjs`、`pnpm build:windows`，发布工作流同时产出 zip；README 增加 Windows 安装、升级、服务注册要点，`docs/development.md` 增加构建命令 | WP-022 | planned |
