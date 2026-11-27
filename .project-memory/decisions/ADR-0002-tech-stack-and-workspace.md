---
doc_type: adr
status: accepted
updated: 2026-11-27
tags: [决定, 技术栈, 工程结构]
---

# ADR-0002 技术栈与工程结构

## 目录

- [状态](#状态)
- [替代关系](#替代关系)
- [背景](#背景)
- [决定](#决定)
- [理由](#理由)
- [影响](#影响)
- [替代方案](#替代方案)

## 状态

accepted

## 替代关系

| 被替代的 ADR | 原路径 | 原因 |
| --- | --- | --- |
| 无 | 无 | 新决定 |

## 背景

项目是一个 Web 文件管理器，后端要以流的方式处理大文件上传下载，前端要在桌面和手机浏览器上使用。以后可能扩展到 Windows 和 Android。

## 决定

1. 全部用 TypeScript；脚本用 `.mjs`。
2. 后端用 Fastify，插件用 `@fastify/static`、`@fastify/cookie`。上传不用 `multipart/form-data`：每个文件一次上传，内容分块以原始请求体发送，由路由直接以流的形式写进文件。
3. 前端用 React + Vite。
4. pnpm workspace，三个包：`apps/server`、`apps/web`、`apps/shared`；接口的 zod schema 和类型放 `apps/shared`，前后端共用。
5. 工程配置（pnpm 版本策略、TypeScript、ESLint、Prettier、检查和测试入口）参照维护者的另一个项目 galgame-savedata-sync，差异写在 [编码约定](../standards/coding.md) 和 [测试约定](../standards/testing.md)。

## 理由

- Fastify 的请求和响应都能直接接流，内置 schema 校验和日志；插件覆盖了静态文件和 cookie。
- 分块上传让每个请求的大小不超过 `upload.chunkSizeMiB`，避开反向代理的请求体上限；每个文件单独上传，进度、取消和同名处理都按文件进行。
- 接口类型共用一份 schema，前后端不会各写一套而不一致。
- 沿用已有项目的工程配置，可以直接复用检查脚本和 lint 规则。

## 影响

- 好处：前后端同一语言；接口改动由类型检查发现。
- 代价：workspace 需要按包分别配置 tsconfig 和 ESLint 的导入限制。

## 替代方案

| 方案 | 没采用的原因 |
| --- | --- |
| Express | 流式处理和校验要自己拼装，类型支持弱 |
| Hono | 主要优势是多运行时；本项目只跑在 Node 上 |
| 单包（不分 workspace） | 前端代码可能误导入 Node 模块，边界只能靠约定 |
