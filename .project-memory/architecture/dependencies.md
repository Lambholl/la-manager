---
doc_type: dependencies
status: active
updated: 2026-11-29
tags: [依赖]
---

# 外部依赖

主要的运行时依赖和构建工具。具体版本见各 `package.json`，写法见[编码约定](../standards/coding.md)。“约束”列注明是否已安装。

| 依赖 | 用途 | 约束 | 风险 |
| --- | --- | --- | --- |
| Fastify | HTTP 服务 | 见 [ADR-0002](../decisions/ADR-0002-tech-stack-and-workspace.md)；已安装 | 无 |
| `@fastify/static` | 前端构建产物 | MIT；已安装 | 无 |
| wouter | 前端路由 | Unlicense；已安装 | 无 |
| zod | 接口 schema 和配置校验 | 版本写在 `pnpm-workspace.yaml` 的 `catalog`；已安装 | 无 |
| smol-toml | 解析配置文件 | 纯 JavaScript，MIT；已安装 | 无 |
| React、Vite | 前端 | 已安装 | 无 |
| Base UI（`@base-ui/react`） | 无样式交互控件 | 见 [ADR-0003](../decisions/ADR-0003-ui-headless-components-and-editor.md)；已安装 | R-002 |
| lucide-react | 图标 | ISC；按需打包，只打进用到的图标；已安装 | 无 |
| TanStack Table、TanStack Virtual | 文件列表的排序、选中和虚拟滚动 | 已安装（`@tanstack/react-table` 9，`@tanstack/react-virtual` 3） | Table 9 的 API 与 8 不同，用法以包内 `skills/` 和类型声明为准；加入后主 chunk 超过 Vite 默认的 500 kB 提示线 |
| CodeMirror 6、`@replit/codemirror-vscode-keymap` | 文本编辑器和 VS Code 键位 | MIT；`@codemirror/language-data` 按扩展名按需加载语法包；键位包的 peer 依赖 `@codemirror/lint` 也写进 `dependencies`；已安装 | 无 |
| markdown-it、DOMPurify | 渲染 Markdown 预览并清洗结果 | markdown-it 为 MIT，DOMPurify 为 MPL-2.0 或 Apache-2.0（按 Apache-2.0 使用）；已安装 | 无 |
| pdfjs-dist | 在页面里渲染 PDF | Apache-2.0；CMap、标准字体、wasm 和 ICC 数据文件由 `vite.config.ts` 复制到 `/assets/pdfjs-<版本>/`；可选依赖 `@napi-rs/canvas` 只在 Node 里渲染时用，由 `pnpm-workspace.yaml` 的 `ignoredOptionalDependencies` 跳过；已安装 | 无 |
| `ignore` | 按 `.gitignore` 语法匹配排除规则 | 见 [ADR-0006](../decisions/ADR-0006-file-access-boundary.md)；已安装 | 无 |
| `@yao-pkg/pkg` | 打包内嵌 Node 的可执行文件 | 开发依赖；见 [ADR-0005](../decisions/ADR-0005-deb-packaging-with-embedded-node.md)。目标 `node24-linux-x64` 和 `node24-win-x64`（pkg-fetch 3.6.8 提供 v24.22.3），基础二进制约 75 MB 至 95 MB，每个目标首次打包时从 GitHub 下载并缓存在本机 | 无 |
| esbuild | 后端打包成单文件 | 开发依赖；已安装 | 无 |
| TypeScript | 类型检查 | 停在 5.x：typescript-eslint 依赖 TypeScript 的 JavaScript API，7.x（原生实现）不提供 | 无 |
