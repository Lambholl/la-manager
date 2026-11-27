---
doc_type: work-packages
status: active
id_prefix: WP
id_high_water: 7
updated: 2026-11-27
tags: [工作包]
---

# 工作包登记

一包承担一个主要能力边界；范围扩大时先拆包并保留原包交接，同一交付物只写在一个包。完成后将结论吸收到对应文档并删除对应行，编号不复用。规则见 `project-memory` 技能“工作包”。本项目每个工作包单独验收和提交。

[路线图](../project/roadmap.md) M-002 后端核心剩下的工作包。路径沙箱、认证与授权已完成，见[代码地图](code-map.md)。

| ID | 工作包 | 内容与完成标准 | 依赖 | 状态 |
| --- | --- | --- | --- | --- |
| WP-004 | 传输 | 上传、单文件下载（Range、`If-Range`、`Content-Disposition`）、公开直链、签名下载链接、打包下载、文件响应的安全头。完成标准：RFC 9110 的 Range 行为、RFC 6266 文件名、签名链接的篡改、过期和作废有长期测试 | 无 | planned |
| WP-005 | 解压 | zip、tar、tar.gz 解压，条目越界检查和总量上限。完成标准：越界条目被拒绝、总量上限生效有长期测试 | 无 | planned |
