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
| WP-023 | Windows zip 发布 | `packaging/windows/config.toml`、`scripts/build-windows-zip.mjs`、`pnpm build:windows`，发布工作流同时产出 zip；README 增加 Windows 安装、升级、服务注册要点，`docs/development.md` 增加构建命令 | 无 | planned |
