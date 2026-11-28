---
doc_type: standards-coding
status: active
updated: 2026-11-28
tags: [编码规范]
---

# 编码约定

`coding-standards` 技能的项目取值和差异。通用规则见该技能，这里不重复。工具配置参照 galgame-savedata-sync 的同名文件。

## 目录

- [取值](#取值)
- [差异](#差异)
  - [格式与工具](#格式与工具)
  - [依赖](#依赖)
  - [命名](#命名)
  - [模块边界](#模块边界)
  - [安全](#安全)
  - [React 与界面代码](#react-与界面代码)

## 取值

| 项目 | 取值 |
| --- | --- |
| 语言 | TypeScript（`apps/server`、`apps/web`、`apps/shared`）；脚本用 `.mjs` |
| 注释语言 | 中文；代码标识、API 名称和工具指令保留原文 |
| 工具配置 | `.editorconfig`、`.gitattributes`、`.prettierrc.json`、`.prettierignore`、`eslint.config.mjs`、`tsconfig.base.json`、`pnpm-workspace.yaml`、`.npmrc` |
| 检查入口 | `pnpm check` 依次运行类型检查、ESLint、构建、依赖版本写法检查、文本编码检查和 Prettier，某一步失败即停止。文本编码和格式检查放最后，不挡住前面的结果。`pnpm format` 自动修复 |
| 运行时 | 开发用 Node 22.13 及以上或 24 及以上，pnpm 10；`engine-strict` 开启 |
| 许可证和作者署名 | AGPL-3.0，见根目录 `LICENSE`；源码不加版权头；第三方版权与许可声明保留原文 |

## 差异

### 格式与工具

| 规则 | 原因 | 适用范围 |
| --- | --- | --- |
| 不写行尾分号，保留必要的 ASI 防护分号；单引号；行宽 100；多行末尾加逗号 | `.prettierrc.json` 的设置 | JS、TS |
| Markdown 不由 Prettier 排版，人工维护；编码和换行由 `scripts/check-text.mjs` 检查 | Prettier 会改写表格和中文换行 | 全部 Markdown |
| 默认导出只用于框架要求的配置文件 | 框架按默认导出读取配置 | `eslint.config.mjs`、`vite.config.ts` 等 |
| `config.example.toml` 不写说明性注释，只把没有默认值的可选键注释掉列出 | 部署时据此生成用户的配置文件，键名已说明用途，中文注释不适合放进去 | `config.example.toml` |
| 文档注释由 `jsdoc/require-jsdoc`（`publicOnly`）检查 | 模块外可见的符号都要有文档注释 | TypeScript |
| deb 维护脚本用 `#!/bin/sh` 和 `set -e`，只用 POSIX sh 语法 | Debian 维护脚本的惯例，与 `dh_installsystemd` 生成的片段一致 | `packaging/deb/` |

### 依赖

| 规则 | 原因 | 适用范围 |
| --- | --- | --- |
| `dependencies` 写精确版本，`devDependencies` 写 `^` 范围，由 `scripts/check-dependency-specs.mjs` 检查；几个包共用的运行时库（如 zod）版本只写在 `pnpm-workspace.yaml` 的 `catalog`，各 `package.json` 写 `catalog:` | 运行时依赖升级后要复测，只能逐个有意识地升级；开发工具出问题由 `pnpm check` 发现 | 根和各应用的 `package.json` |
| `.npmrc` 设 `save-exact`；`pnpm-workspace.yaml` 设 `minimumReleaseAge` 为 3 天，等不了的安全修复临时加进 `minimumReleaseAgeExclude`，升级后删掉 | 被投毒的版本通常在几小时到几天内下架 | 依赖 |
| `@types/node` 主版本跟随内嵌 Node | 防止用到内嵌 Node 没有的 API | 依赖 |
| 不引入需要编译的原生模块 | pkg 打包和以后的 Windows、Android 支持，见[约束](../requirements/constraints.md) | 运行时依赖 |
| 新增运行时依赖前核对许可证与 AGPL-3.0 兼容 | 发布产物以 AGPL-3.0 分发 | 运行时依赖 |

### 命名

| 规则 | 原因 | 适用范围 |
| --- | --- | --- |
| React 组件文件 PascalCase，其余模块和脚本 kebab-case | 沿用 galgame-savedata-sync 的约定 | TS、TSX、MJS |
| 布尔名由 `@typescript-eslint/naming-convention` 检查前缀，前缀后的主体用 PascalCase；接口和配置字段同样遵守 | 统一命名，配置文件字段也是公开接口 | TypeScript |
| JSX 里 `checked`、`disabled`、`hidden`、`indeterminate`、`open`、`readOnly`、`required` 不加前缀 | 和 DOM 属性、组件库 props 同名 | TSX |
| 未使用的参数必须以 `_` 开头 | `tsconfig` 开启了 `noUnusedParameters` | TypeScript |
| 对象字面量的属性名和导入名不检查命名 | 要和外部接口、第三方库的字段一致 | TypeScript |
| 日期和时间一律用 Unix 毫秒时间戳（number），名称以 `Ms` 结尾（如 `modifiedAtMs`）；时长同样用毫秒并以 `Ms` 结尾，HTTP 头等外部标准规定单位的除外。不用 `Date` 对象和 ISO 字符串 | 接口、日志和内部计算用同一种表示，不用换算时区 | `apps/server`、`apps/shared` |

### 模块边界

| 规则 | 原因 | 适用范围 |
| --- | --- | --- |
| `apps/shared` 只用纯 TypeScript，不引入 React、DOM、Node API | 前后端都要能导入 | `apps/shared`；ESLint `no-restricted-imports` 检查 |
| `apps/server` 和 `apps/web` 互不导入对方源码，只通过 `apps/shared` 共用代码 | 前端不能打包进 Node 代码，后端不能依赖界面 | ESLint 检查 |
| 与操作系统相关的代码只放 `apps/server/src/platform/`，其他模块不判断 `process.platform` | 以后支持 Windows、Android 时只加实现 | `apps/server` |
| 只有 `apps/server/src/sandbox/` 能导入 `node:fs` 和 `node:fs/promises`；配置读取等不含用户输入路径的例外在 ESLint 配置里逐个登记 | 越界检查集中在一处，见 [ADR-0006](../decisions/ADR-0006-file-access-boundary.md) | `apps/server`；ESLint 检查 |

### 安全

| 规则 | 原因 | 适用范围 |
| --- | --- | --- |
| 每个路由声明对应的操作，授权只通过 `apps/shared` 权限矩阵的查询函数完成；路由和业务代码里不写针对具体身份的判断（如 `isAdmin`）。权限矩阵的改动须经维护者同意 | 权限集中在一处，修正或增加身份时不漏改，见 [ADR-0007](../decisions/ADR-0007-permission-matrix-and-file-responses.md) | `apps/server`、`apps/web` |
| 接口参数在路由入口用 `apps/shared` 的 zod schema 校验一次，之后的代码不再重复校验 | 外部输入只在进入系统的地方校验 | `apps/server/src/routes` |
| 日志不写密码、cookie、会话密钥和文件内容；登录失败日志只写客户端 IP 和固定格式的事件名 | 日志进 journald，可被其他管理员读取 | `apps/server` |

### React 与界面代码

| 规则 | 原因 | 适用范围 |
| --- | --- | --- |
| 界面文字全部经文案键取用，不在组件里写字面量文字；`zh` 文案表是基准类型，`ja`、`en` 缺键时类型检查失败 | 三种语言要同步，见 [ADR-0003](../decisions/ADR-0003-ui-headless-components-and-editor.md) | `apps/web` |
| 后端返回的错误按错误码映射到文案键；没有映射的错误码显示通用错误和错误码 | 后端不返回界面文字 | `apps/web` |
| 日期和时间用固定格式（`yy-MM-dd HH:mm` 等），不用按区域格式化的接口；文件大小用二进制单位；名称排序用固定规则的比较函数，在前端排 | 显示不随系统区域变化；后端内嵌 Node 只带英文区域数据 | `apps/web`、`apps/shared` |
| 颜色、阴影、圆角只用主题 CSS 变量，不在组件样式里写颜色字面量 | 亮色、暗色主题只替换变量 | `apps/web` |
| 组件样式用 CSS Modules（`组件名.module.css`），全局样式只放 `src/styles/` | 类名不互相冲突，Vite 自带支持，不加依赖 | `apps/web` |
| 组件展示页（`src/showcase/`）的控制条和分区标题直接写英文或组件名，不经文案表；展示页里的应用组件照常用文案键 | 展示页只在开发服务器上给开发者看，不进构建产物 | `apps/web/src/showcase/` |
| 条件渲染写成 `cond ? <X /> : null`，不用 `cond && <X />`（左侧是比较表达式时除外） | `0` 或空字符串会被渲染出来；`react/jsx-no-leaked-render` 检查 | TSX |
| 按请求键重置的状态在渲染时用“上一次的键”比较后调整，不在 effect 里 `setState`；回调要读最新值时用 ref，并在 `useLayoutEffect` 里同步 | react-hooks 7 的 `set-state-in-effect`、`refs` 规则 | TSX |
