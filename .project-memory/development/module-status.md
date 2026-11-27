---
doc_type: module-status
status: active
updated: 2026-11-27
tags: [模块状态]
---

# 模块状态

## 目录

- [1. 当前模块](#1-当前模块)
- [2. 状态说明](#2-状态说明)

只记还没做完，或做完但还有遗留的模块。做完且没有遗留的模块删掉这一行；模块在哪见[代码地图](code-map.md)。

## 1. 当前模块

| 模块 | 状态 | 边界与风险 | 下一步 |
| --- | --- | --- | --- |
| 后端（`apps/server`） | active | 已有配置读取、`/api/health`、路径沙箱、权限矩阵、登录与会话、`passwd` 子命令、浏览与搜索、新建、改名、移动、复制、删除、回收站和文本编辑 | 按[工作包](work-packages.md)推进[路线图](../project/roadmap.md) M-002 |
| 前端（`apps/web`） | active | 只有语言选择和连接状态页面 | M-003 |
| 打包与发布 | not-started | 无 | M-004 |

## 2. 状态说明

| 状态 | 含义 |
| --- | --- |
| `not-started` | 尚未开始 |
| `active` | 正在开发 |
| `blocked` | 被阻塞 |
| `done` | 已完成，仍有遗留事项 |
