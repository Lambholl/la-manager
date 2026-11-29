---
doc_type: change-requests
status: active
id_prefix: CR
id_high_water: 1
updated: 2026-11-29
tags: [变更]
---

# 变更请求

记录还没完全写进需求、范围或架构的变更，以及实现、验证或迁移还有缺口的变更。闭环且结论已经写进对应文档后删除这一行。

| ID | 变更 | 原因 | 影响 | 状态 |
| --- | --- | --- | --- | --- |
| CR-001 | 增加 Windows x64 便携版（zip）；方案见 [ADR-0008](../decisions/ADR-0008-windows-portable-build.md) | 让个人电脑和局域网里的 Windows 机器也能运行 | 范围、约束、REQ-019、架构总览、ADR-0005、ADR-0006 已包含 Windows 版；`pnpm build:windows` 产出 zip，发布工作流同时上传 deb 和 zip；还没有经发布工作流实际发布过 | accepted |
