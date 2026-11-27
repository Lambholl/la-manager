---
doc_type: implementation-notes
status: active
updated: 2026-11-27
tags: [实现]
---

# 实现要点

记录读代码不容易看出、改代码时必须知道的实现结论。

| 主题 | 结论 | 原因 | 相关文件 |
| --- | --- | --- | --- |
| 后端开发运行 | `pnpm dev` 用 Node 的类型擦除直接运行 `apps/server/src/*.ts`，不经过编译；发布时由 esbuild 打包 | 开发时不需要构建步骤 | `apps/server/package.json`、`apps/server/scripts/build.mjs` |
| 只用可擦除的 TypeScript 语法 | `tsconfig.base.json` 开启 `erasableSyntaxOnly`：不能用 `enum`、`namespace`、构造函数参数属性；导入写 `.ts` 扩展名 | Node 的类型擦除只删除类型，不转换语法 | `tsconfig.base.json` |
| esbuild 产物里的 `require` | 打包结果顶部用 `createRequire` 定义 `require` | ESM 产物里打包进来的 CommonJS 依赖会调用 `require` | `apps/server/scripts/build.mjs` |
| 依赖的最短发布时间 | 新增或升级依赖时，若最新版本发布不满 3 天，`pnpm install` 直接报错；精确版本要选发布满 3 天的版本 | `pnpm-workspace.yaml` 的 `minimumReleaseAge` | `pnpm-workspace.yaml` |
