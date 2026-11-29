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
| CR-001 | 增加 Windows x64 便携版（zip），参照 nginx、PHP 的 Windows 版定位；方案见 [ADR-0008](../decisions/ADR-0008-windows-portable-build.md) | 范围里 Windows 原为“本期不做” | 范围、约束、REQ-019、架构总览、ADR-0005、ADR-0006 已同步；平台层、`-c` 参数和路径沙箱的 Windows 规则已实现；zip 发布未完成，见 WP-023 | accepted |
