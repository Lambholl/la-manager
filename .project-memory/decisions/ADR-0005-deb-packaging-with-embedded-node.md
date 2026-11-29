---
doc_type: adr
status: accepted
updated: 2026-11-29
tags: [决定, 打包, 发布, deb]
---

# ADR-0005 以内嵌 Node 的可执行文件打 deb 包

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

目标系统是 Debian 12、13。Debian 13 软件源里的 nodejs 是 20.x，上游已停止维护。以后可能要出 Windows 可执行文件。

## 决定

1. 后端用 esbuild 打成单个文件，再用 `@yao-pkg/pkg` 打成内嵌 Node 的 linux-x64 可执行文件。内嵌 Node 的主版本选打包时上游仍在维护的 LTS，当前为 Node 24：`@yao-pkg/pkg-fetch` 3.6.8 提供 v24.22.3 的 linux-x64 基础二进制，已验证能下载并运行。以源码形式打包（`--no-bytecode`）：编成 V8 字节码的产物在 v24.22.3 上启动时就因生成错误堆栈而崩溃，源码本来公开，不需要字节码保护。`@types/node` 跟随该主版本。
2. deb 包用 `dpkg-deb` 直接构建，包名 `la-manager`，只打 amd64。安装布局见[架构总览](../architecture/overview.md#安装布局)。
3. `/etc/la-manager/config.toml` 登记为 conffile，内容是 `config.example.toml`，升级不覆盖修改过的配置。
4. 维护脚本：`postinst` 创建系统用户 `la-manager`，把配置文件改为 `root:la-manager`、0640；首次安装时创建默认根目录 `/srv/files`（已存在时不动），启用服务但不启动，最后提示用 `la-manager passwd` 设置密码、按需改根目录后再启动服务；升级时只重启正在运行的服务，部署方停用过的服务保持停用。`prerm` 在卸载时停止服务；`postrm purge` 删除配置、数据目录和系统用户，根目录不动。systemd 部分沿用 `dh_installsystemd` 生成的片段。
5. systemd 单元以 `la-manager` 用户运行，开启 `NoNewPrivileges`、`ProtectSystem=strict`、`PrivateTmp`，可写路径只有数据目录（`StateDirectory`）和默认根目录 `/srv/files`（`ReadWritePaths`），部署方用 drop-in 增加根目录。
6. 发布：在 `master` 的提交上打 `vX.Y.Z` tag，GitHub Actions 在 `ubuntu-22.04` 上先调用推送检查的工作流跑 `pnpm check`、`pnpm test`，通过后构建并创建草稿 Release，产物命名 `la-manager-<版本>-linux-amd64.deb`。工作流引用的 action 固定到提交哈希。同一个 tag 还构建 Windows 便携 zip，见 [ADR-0008](ADR-0008-windows-portable-build.md) 第 7 节。

## 理由

- 内嵌 Node 让服务器不依赖系统 Node 的版本，也不需要安装 NodeSource 等第三方源。
- galgame-savedata-sync 已在 Windows 和 Linux 上用 `@yao-pkg/pkg` 打包 Node 进程，流程和坑都已知；以后出 Windows 可执行文件走同一条路。
- 项目没有 Tauri 等自带打包器的框架，`dpkg-deb` 是最少依赖的构建方式。
- 在 `ubuntu-22.04` 上构建，可执行文件要求的 glibc 不高于 2.35，Debian 12（2.36）和 13 都能运行。

## 影响

- 好处：安装后不用另装运行时；Windows 版可以复用打包脚本。
- 代价：deb 包约 100 MB；内嵌 Node 只带英文区域数据，后端不能用依赖区域数据的接口；Node 安全更新要重新发版。

## 替代方案

| 方案 | 没采用的原因 |
| --- | --- |
| `Depends: nodejs`，用系统 Node | Debian 13 的 nodejs 20.x 已停止上游维护；代码要长期兼容旧版本 |
| Node 官方 SEA（单可执行应用） | pkg 的打包流程已在 galgame-savedata-sync 中验证；换 SEA 要重新验证资源打包和发布流程 |
| nfpm 等打包工具 | 多一个 Go 工具依赖；`dpkg-deb` 已够用 |
