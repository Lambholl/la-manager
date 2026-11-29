---
doc_type: scope
status: active
updated: 2026-11-29
tags: [范围]
---

# 范围

## 目录

- [本期做](#本期做)
- [本期不做](#本期不做)

## 本期做

| 事项 | 说明 |
| --- | --- |
| 文件管理功能 | REQ-001 至 REQ-004、REQ-006、REQ-007、REQ-016，见[产品需求](product.md) |
| 认证与访问边界 | REQ-008 至 REQ-010、REQ-015、REQ-017 |
| 反向代理接入 | REQ-011；只提供后端侧的监听和可信代理设置 |
| 界面 | REQ-012、REQ-013 |
| deb 包和 systemd 单元 | REQ-014；只打 amd64 |
| Windows 便携版 | REQ-019；x64 zip，方案见 [ADR-0008](../decisions/ADR-0008-windows-portable-build.md) |

## 本期不做

| 事项 | 原因 |
| --- | --- |
| 部署流程、反向代理配置 | 由部署方负责 |
| 多用户和权限分级 | 只有一名用户；账号存储方式留了扩展余地，见 [ADR-0004](../decisions/ADR-0004-single-user-auth-without-database.md) |
| 管理系统文件、以 root 运行 | 服务以专用系统用户运行，只访问根目录 |
| Android | 系统相关代码集中在 `apps/server/src/platform/`，以后扩展时只加实现 |
| Windows 安装程序、内置服务注册、arm64、代码签名 | Windows 版按 nginx、PHP 的 Windows 版定位只发 zip，完整清单见 [ADR-0008](../decisions/ADR-0008-windows-portable-build.md) 第 8 节 |
| arm64 和其他架构的 deb | 当前只有 amd64 服务器 |
| rpm、AppImage 等其他包格式 | 目标系统是 Debian 系 |
| 解压 zip、tar、tar.gz（REQ-005） | 以后要做时另提变更，条目越界检查和总量上限按 [ADR-0006](../decisions/ADR-0006-file-access-boundary.md) 第 5 条 |
| 按子路径设置公开 | 公开只按根目录设置；需要部分公开时单独登记一个根目录 |
| 跨页面刷新和服务重启的断点续传（如 tus 协议） | 上传按块发送，失败的块可以从已收到的位置重发；进行中的上传只保存在服务进程内存里，需要时另提变更 |
| 给他人的分享链接（可设密码、访问次数、长期有效） | 单用户场景暂不需要；REQ-016 的下载链接只给用户自己的下载器用 |
