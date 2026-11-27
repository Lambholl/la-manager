---
doc_type: adr
status: accepted
updated: 2026-11-27
tags: [决定, 界面, 组件库, 编辑器, 国际化]
---

# ADR-0003 界面：无样式组件库自绘 Neumorphism，CodeMirror 6 编辑器，自建语言包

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

界面采用 Neumorphism 风格：背景和控件同色，靠一亮一暗两层 `box-shadow` 表现凸起和凹陷，控件不画边框。用户会用手机浏览器编辑文本。界面要支持中文（简体字）、日语、英语，不区分地区变体。

## 决定

1. 交互控件用 Base UI（MUI 维护的无样式 React 组件库）：Menu、ContextMenu、Dialog、Toast、Tooltip、Progress 等。外观全部自己写 CSS。
2. 主题用 CSS 变量：表面色、亮阴影色、暗阴影色、文字色、强调色；控件有凸起、凹陷、按下三种状态。暗色主题只替换变量值。
3. 文件列表用 TanStack Table + TanStack Virtual。
4. 文本编辑器用 CodeMirror 6，加 `@replit/codemirror-vscode-keymap` 提供 VS Code 键位；桌面和触屏共用。编辑器自带的界面文字（搜索面板等）通过 `EditorState.phrases` 翻译。
5. 语言包自己实现，不引入 i18n 库：以 `zh` 的文案表为基准类型，`ja`、`en` 必须有相同的键；文案可以是带参数的函数。浏览器语言按主标签匹配，同一语言的地区变体共用一份语言包。做法参照 galgame-savedata-sync 的 `apps/shared/src/i18n`。
6. 日期和时间用固定格式，不随界面语言变化；文件大小用二进制单位。

## 理由

- Neumorphism 依赖阴影和无边框。antd 等成品组件库自带边框、阴影和 hover 样式，要大量覆盖，升级时容易失效；无样式组件库只提供键盘交互、焦点管理和 ARIA，外观不用对抗默认样式。
- CodeMirror 6 基于浏览器原生的 contenteditable，触屏上的选区拖柄、输入法和长按菜单都可用；Monaco 不支持移动端。加上 VS Code 键位后，多光标、选中下一个相同词、搜索替换等常用操作与 VS Code 一致。
- 三种语言的文案量不大；基准类型让缺键在类型检查时报错，不需要运行时库。

## 影响

- 好处：外观完全可控；编辑器在所有设备上行为一致；编辑器体积为数百 KB，Monaco 为数 MB。
- 代价：基础控件（按钮、输入框、开关、卡片）要自己实现样式；没有 Monaco 的命令面板和 JS/TS 智能补全。
- Neumorphism 对比度低，文字和焦点环要单独保证可读，见 REQ-013。

## 替代方案

| 方案 | 没采用的原因 |
| --- | --- |
| antd 定制主题 | token 改不到边框和多层阴影，需要大量样式覆盖 |
| Uber 的 Base Web（`baseui`） | 基本停止维护，依赖小众的 styletron |
| Monaco 编辑器 | 不支持触屏；体积大 |
| 桌面用 Monaco、触屏用 CodeMirror | 两套编辑器的主题、配置和打包都要维护两份 |
| i18next 等 i18n 库 | 缺键不能在类型检查时发现；文案量小，不需要运行时加载 |
