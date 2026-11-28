---
doc_type: work-packages
status: active
id_prefix: WP
id_high_water: 19
updated: 2026-11-28
tags: [工作包]
---

# 工作包登记

一包承担一个主要能力边界；范围扩大时先拆包并保留原包交接，同一交付物只写在一个包。完成后将结论吸收到对应文档并删除对应行，编号不复用。规则见 `project-memory` 技能“工作包”。本项目每个工作包单独验收和提交。

[路线图](../project/roadmap.md) M-004 打包与发布的工作包，按编号顺序做，做法见 [ADR-0005](../decisions/ADR-0005-deb-packaging-with-embedded-node.md)。已完成的前后端模块见[代码地图](code-map.md)。

| ID | 工作包 | 内容与完成标准 | 依赖 | 状态 |
| --- | --- | --- | --- | --- |
| WP-019 | 发布工作流 | GitHub Actions 在 `vX.Y.Z` tag 上构建 deb 并创建草稿 Release。完成标准：工作流文件写完，构建步骤在本地跑通 | 无 | planned |
