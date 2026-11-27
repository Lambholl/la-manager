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
| 排除规则的匹配 | 交给 `ignore` 的路径是相对根目录的 POSIX 路径，文件夹末尾加 `/`，否则以 `/` 结尾的规则不匹配文件夹；父文件夹被排除后，`!` 不能重新包含其中的内容；`.la-trash` 在调用 `ignore` 之前单独判断 | `ignore` 的语义与 Git 一致，按路径字符串判断，不访问文件系统 | `apps/server/src/sandbox/exclusion.ts` |
| 真实路径所在的根目录 | 根目录相互嵌套时，真实路径归属最深的根目录，排除规则按这个根目录判断；解析结果的 `realLocation` 给出它，授权要同时检查它和请求的根目录 | 公开根目录里的符号链接可能指向私有根目录 | `apps/server/src/sandbox/sandbox.ts` |
| `O_NOFOLLOW` 的范围 | `openForRead` 用 `O_NOFOLLOW` 打开解析出的真实路径，只防最后一级在解析之后被换成符号链接；中间的文件夹在两次检查之间被换掉时防不住 | 不引入原生模块就拿不到 `openat` 逐级打开 | `apps/server/src/sandbox/sandbox.ts` |
