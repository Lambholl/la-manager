---
doc_type: index
status: active
updated: 2026-11-28
tags: [索引]
---

# 项目记忆索引

## 目录

- [当前工作](#当前工作)
- [按任务查找](#按任务查找)
- [文档目录](#文档目录)

## 当前工作

| 工作 | 状态 | 相关记忆文档 | 相关代码或配置 | 已完成 | 下一步 |
| --- | --- | --- | --- | --- | --- |

## 按任务查找

| 任务 | 先读 |
| --- | --- |
| 目标、术语、路线图 | `project/` |
| 需求、范围、约束、开放问题 | `requirements/` |
| 架构、接口、数据流、决定 | `architecture/`、`decisions/` |
| 实现、工作包、代码位置、已知问题、风险 | `development/` |
| 写或改代码 | `standards/coding.md`，以及 `development/code-map.md` 里相关路径的约定 |
| 测试、验收 | `standards/testing.md`、`testing/` |
| 写文档 | `standards/writing.md`、`project/glossary.md` |
| 提交、发布 | `standards/commit.md` |

## 文档目录

| 文档 | 标题 | 状态 | 标签 |
| --- | --- | --- | --- |
| `architecture/api-contracts.md` | 接口 | draft | 接口 |
| `architecture/dependencies.md` | 外部依赖 | active | 依赖 |
| `architecture/overview.md` | 架构总览 | active | 架构 |
| `decisions/ADR-0002-tech-stack-and-workspace.md` | ADR-0002 技术栈与工程结构 | accepted | 决定, 技术栈, 工程结构 |
| `decisions/ADR-0003-ui-headless-components-and-editor.md` | ADR-0003 界面：无样式组件库自绘 Neumorphism，CodeMirror 6 编辑器，自建语言包 | accepted | 决定, 界面, 组件库, 编辑器, 国际化 |
| `decisions/ADR-0004-single-user-auth-without-database.md` | ADR-0004 单用户认证：配置文件存密码哈希，不用数据库，后端登录限流 | accepted | 决定, 认证, 安全 |
| `decisions/ADR-0005-deb-packaging-with-embedded-node.md` | ADR-0005 以内嵌 Node 的可执行文件打 deb 包 | accepted | 决定, 打包, 发布, deb |
| `decisions/ADR-0006-file-access-boundary.md` | ADR-0006 文件访问边界：根目录、路径沙箱、符号链接和排除规则 | accepted | 决定, 安全, 文件系统, 符号链接, 排除规则 |
| `decisions/ADR-0007-permission-matrix-and-file-responses.md` | ADR-0007 权限矩阵、公开只读访问与文件响应 | accepted | 决定, 认证, 安全, 权限矩阵, 公开访问, 下载 |
| `decisions/ADR-0008-windows-portable-build.md` | ADR-0008 Windows 便携版：zip 分发、平台层与路径沙箱的 Windows 规则 | accepted | 决定, Windows, 打包, 平台层, 安全, 文件系统 |
| `development/code-map.md` | 代码地图 | active | 代码地图 |
| `development/implementation-notes.md` | 实现要点 | active | 实现 |
| `development/known-issues.md` | 已知问题 | active | 已知问题 |
| `development/module-status.md` | 模块状态 | active | 模块状态 |
| `development/risks.md` | 风险 | active | 风险 |
| `development/work-packages.md` | 工作包登记 | active | 工作包 |
| `project/charter.md` | 项目章程 | active | 目标 |
| `project/glossary.md` | 术语表 | active | 术语 |
| `project/roadmap.md` | 路线图 | active | 路线图 |
| `requirements/change-requests.md` | 变更请求 | active | 变更 |
| `requirements/constraints.md` | 约束 | active | 约束 |
| `requirements/open-questions.md` | 开放问题 | active | 开放问题 |
| `requirements/product.md` | 产品需求 | active | 需求 |
| `requirements/scope.md` | 范围 | active | 范围 |
| `standards/coding.md` | 编码约定 | active | 编码规范 |
| `standards/commit.md` | 提交约定 | active | 提交规范 |
| `standards/testing.md` | 测试约定 | active | 测试规范 |
| `standards/writing.md` | 写作约定 | active | 写作规范 |
| `testing/acceptance.md` | 验收标准 | active | 验收 |
| `testing/coverage-gaps.md` | 测试缺口 | active | 测试缺口 |
| `testing/regression-notes.md` | 回归状态 | active | 回归 |
| `testing/test-cases.md` | 测试用例 | active | 测试用例 |
