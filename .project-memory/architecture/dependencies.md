---
doc_type: dependencies
status: active
updated: 2026-11-27
tags: [依赖]
---

# 外部依赖

已选定、还没安装的主要依赖。版本在工程骨架阶段确定，写法见[编码约定](../standards/coding.md)。

| 依赖 | 用途 | 约束 | 风险 |
| --- | --- | --- | --- |
| Fastify 及 `@fastify/multipart`、`@fastify/static`、`@fastify/cookie` | HTTP 服务、流式上传、静态文件、cookie | 见 [ADR-0002](../decisions/ADR-0002-tech-stack-and-workspace.md) | 无 |
| zod | 接口 schema 和配置校验 | 放在 `apps/shared`，前后端共用 | 无 |
| React、Vite | 前端 | 无 | 无 |
| Base UI | 无样式交互控件 | 见 [ADR-0003](../decisions/ADR-0003-ui-headless-components-and-editor.md) | R-002 |
| TanStack Table、TanStack Virtual | 文件列表和虚拟滚动 | 无 | 无 |
| CodeMirror 6、`@replit/codemirror-vscode-keymap` | 文本编辑器和 VS Code 键位 | 语言高亮按需加载 | 无 |
| zip 打包、zip 与 tar 解压库 | REQ-003、REQ-005 | 必须支持流式读写；纯 JavaScript 实现 | 具体库待选型时确定 |
| TOML 解析库 | 读写配置文件 | 纯 JavaScript 实现 | 具体库待选型时确定 |
| `ignore` | 按 `.gitignore` 语法匹配排除规则 | 见 [ADR-0006](../decisions/ADR-0006-file-access-boundary.md) | 无 |
| `@yao-pkg/pkg` | 打包内嵌 Node 的可执行文件 | 开发依赖；见 [ADR-0005](../decisions/ADR-0005-deb-packaging-with-embedded-node.md) | R-001 |
| esbuild | 后端打包成单文件 | 开发依赖 | 无 |
