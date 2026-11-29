---
doc_type: adr
status: accepted
updated: 2026-11-29
tags: [决定, Windows, 打包, 平台层, 安全, 文件系统]
---

# ADR-0008 Windows 便携版：zip 分发、平台层与路径沙箱的 Windows 规则

## 目录

- [状态](#状态)
- [替代关系](#替代关系)
- [背景](#背景)
- [决定](#决定)
  - [1. 定位与支持范围](#1-定位与支持范围)
  - [2. zip 布局与默认路径](#2-zip-布局与默认路径)
  - [3. 配置](#3-配置)
  - [4. 运行与停止](#4-运行与停止)
  - [5. 平台层](#5-平台层)
  - [6. 路径沙箱的 Windows 规则](#6-路径沙箱的-windows-规则)
  - [7. 构建、测试与发布](#7-构建测试与发布)
  - [8. 不做](#8-不做)
- [理由](#理由)
- [影响](#影响)
- [替代方案](#替代方案)

## 状态

accepted。实施分为 WP-020 至 WP-023（WP-020、WP-021 已完成），见[工作包登记](../development/work-packages.md)。

## 替代关系

| 被替代的 ADR | 原路径 | 原因 |
| --- | --- | --- |
| 无 | 无 | 新决定；补充 [ADR-0005](ADR-0005-deb-packaging-with-embedded-node.md) 的发布产物和 [ADR-0006](ADR-0006-file-access-boundary.md) 第 2 条在 Windows 上的做法 |

## 背景

当前只发布 Debian amd64 的 deb 包。Windows 版的使用场景是个人电脑或局域网内的小型服务器，形态参照 nginx、PHP 的 Windows 版：官方提供 zip，解压后在控制台运行，不带安装程序和系统服务，注册服务交给第三方工具。

调查现有代码在 Windows 上的差异：

| 位置 | 问题 |
| --- | --- |
| `sandbox.ts` 的 `#openRegularFile`、上传块写入 | `constants.O_NOFOLLOW`、`O_NONBLOCK` 在 Windows 上为 `undefined`，按位或后不报错，打开文件时最后一级路径的符号链接检查失效 |
| `relative-path.ts` | 只拒绝 `/`、空字节和 `.`、`..`；Windows 上 `\` 也是分隔符，`:` 打开 NTFS 备用数据流，`CON`、`NUL` 等是设备名 |
| `exclusion.ts` | `.la-trash`、`.la-uploads` 按大小写精确比较；NTFS 不区分大小写，`.LA-TRASH` 和 8.3 短名（如 `LA-TRA~1`）指向同一目录。用户配置的规则由 `ignore` 库匹配，默认不区分大小写，两个平台都已如此 |
| `sandbox.ts` 的 `isWithin` | 根目录是盘符根（`D:\`）或 UNC 共享根时，`parent + sep` 变成 `D:\\`，所有子路径都判为不在根目录内 |
| `sandbox.ts` 的 `#describe` | `lstat` 除不存在以外的错误都会抛出；盘符根下的 `pagefile.sys`、`hiberfil.sys` 返回 `EBUSY`，整个目录列不出来 |
| `sandbox.ts` 的 `move` | 只改大小写的改名（`a.txt` → `A.txt`）在 Windows 上先被 `exists` 判为已存在 |
| `sandbox.ts` 的 `#copyEntry` | `symlink(readlink(...))` 不带类型，复制目录联接或指向文件夹的链接会生成文件类型的链接；没有创建符号链接的权限时得到 `EPERM` |
| `load-config.ts`、`main.ts` | 默认路径写死为 `/etc/la-manager/config.toml`、`/usr/lib/la-manager/web` |
| `main.ts` | 只处理 `SIGINT`、`SIGTERM`；Windows 收不到 `SIGTERM`，关闭控制台窗口发的是 `SIGHUP`，Ctrl+Break 发的是 `SIGBREAK` |
| `keys.ts`、`password-hash.ts`、回收站和上传目录 | `0o600`、`0o700` 和 `chown` 在 Windows 上不起作用，文件权限取决于所在目录的 NTFS ACL |
| `cli/passwd.ts` | 按 `LC_ALL`、`LANG` 判断提示语言；Windows 通常没有这些变量，提示为英语 |

[架构总览](../architecture/overview.md)和[编码约定](../standards/coding.md)写了系统相关代码集中在 `apps/server/src/platform/`，但这个目录还不存在，相关代码分散在上表各处。

## 决定

### 1. 定位与支持范围

1. Windows 版是便携 zip：解压即可运行，不写注册表，不装服务，不需要管理员权限。功能与 Linux 版相同，服务以当前登录用户运行，能访问的文件由该用户的权限决定。
2. 推荐场景是个人电脑和局域网。对公网提供服务的部署仍推荐 Linux deb 包；README 写明这一点，不写成“不支持”。
3. 支持 Windows 10、Windows Server 2016 及以上的 x64（内嵌 Node 24 的最低要求）。根目录放在本地 NTFS 卷上；ReFS、exFAT、FAT32 和网络共享上的根目录还没测。开启了按目录区分大小写（`fsutil file setCaseSensitiveInfo`）的目录不支持作为根目录或放在根目录内。

### 2. zip 布局与默认路径

产物名 `la-manager-<版本>-windows-x64.zip`，解压后为：

| 路径 | 内容 |
| --- | --- |
| `la-manager-<版本>\la-manager.exe` | 内嵌 Node 的可执行文件 |
| `la-manager-<版本>\web\` | 前端构建产物 |
| `la-manager-<版本>\config.toml` | Windows 默认配置，见第 3 节 |
| `la-manager-<版本>\files\` | 默认根目录，空目录 |
| `la-manager-<版本>\LICENSE.txt` | 许可证全文 |
| `la-manager-<版本>\data\` | 首次启动时创建，存放会话密钥和下载链接签名密钥 |

默认路径由平台层给出，环境变量仍然优先：

| 项 | 环境变量 | Linux 默认 | Windows 默认 |
| --- | --- | --- | --- |
| 配置文件 | `LA_MANAGER_CONFIG` | `/etc/la-manager/config.toml` | 可执行文件所在目录的 `config.toml` |
| 前端文件 | `LA_MANAGER_WEB_DIR` | `/usr/lib/la-manager/web` | 可执行文件所在目录的 `web\` |

可执行文件所在目录取 `dirname(process.execPath)`。命令行增加 `-c <配置文件路径>`，优先于环境变量，与 nginx、PHP 的用法一致；两个平台都支持。

升级时用新版本的 `la-manager.exe` 和 `web\` 覆盖旧文件，保留 `config.toml`、`data\` 和根目录。README 写明升级步骤。

### 3. 配置

1. 配置中的 `server.dataDir` 和 `roots[].path` 可以写相对路径，按配置文件所在目录解析；两个平台规则相同。Linux 的示例配置继续写绝对路径，已有配置不受影响。
2. Windows 上 `server.listen` 只接受 TCP 地址，写 `unix:` 时配置校验报错。
3. zip 里的 `config.toml` 单独维护在 `packaging/windows/config.toml`，与 `config.example.toml` 的差异只有：

| 键 | Windows 取值 | 原因 |
| --- | --- | --- |
| `server.listen` | `"127.0.0.1:18756"` | 本机浏览器直接访问。不用 8080 等常用端口，避免与其他服务和开发服务器（`pnpm dev` 用 8080）冲突；端口在 Windows 动态端口范围（49152 起）之下。端口被占用或落在 Hyper-V 保留的范围里时改用其他端口。要给局域网用时改成 `0.0.0.0:18756`，首次监听时 Windows 防火墙会询问 |
| `server.dataDir` | `'data'` | 便携布局 |
| `server.allowHttpLogin` | `true` | 本机直接访问没有 HTTPS；放在 HTTPS 反向代理后面时改回 `false` |
| `roots[0].path` | `'files'` | 便携布局 |
| `exclude` | 在 `.git/` 之外加 `$RECYCLE.BIN/`、`System Volume Information/`、`desktop.ini`、`Thumbs.db` | 根目录设在盘符根或资源管理器生成过缩略图的目录时，不列出系统文件 |

4. 示例配置里 Windows 路径用 TOML 单引号字符串（`'D:\share'`），反斜杠不需要转义；README 说明这一点。

### 4. 运行与停止

1. 在命令提示符、PowerShell 或 Windows Terminal 中运行 `la-manager.exe passwd` 设置密码，再运行 `la-manager.exe` 启动，日志输出到控制台。Git Bash 的 mintty 对原生程序不是 TTY，`passwd` 在那里无法隐藏输入，README 写明使用上述三种终端。
2. Windows 上处理 `SIGINT`（Ctrl+C）、`SIGBREAK`（Ctrl+Break）和 `SIGHUP`（关闭控制台窗口），三者都正常关闭服务；Linux 仍处理 `SIGINT`、`SIGTERM`。信号列表由平台层给出。
3. 双击 `la-manager.exe` 时控制台窗口随进程一起关闭，启动失败的报错会一闪而过。Windows 上启动失败且标准输入是 TTY 时，打印报错后等待回车再退出。
4. 注册为 Windows 服务由部署方用 WinSW、NSSM 等第三方工具完成，项目不附带。README 给出要点：以哪个用户运行、工作目录、停止方式为发送 Ctrl+C。

### 5. 平台层

1. 新建 `apps/server/src/platform/`。`index.ts` 在加载时按 `process.platform` 选出 `linux.ts` 或 `win32.ts` 的实现，其他模块只从 `index.ts` 取值，不判断 `process.platform`。未知平台按 Linux 处理。
2. 平台层只提供不触碰用户路径的值和纯函数：默认配置文件路径、默认前端目录、关闭信号列表、是否支持 Unix socket、是否有 `O_NOFOLLOW`、条目名称校验、内部目录名比较、复制链接时用的链接类型判断。
3. 需要对用户路径调用 `node:fs` 的分支（打开文件、复制链接）留在 `apps/server/src/sandbox/`，按平台层给出的值分支。这样 [ADR-0006](ADR-0006-file-access-boundary.md) 第 4 条（只有路径沙箱导入 `node:fs` 处理用户路径）不变。
4. 架构总览中平台层原定的“文件所有者和权限显示、磁盘空间”本期不做，接受本 ADR 时从架构总览删掉，以后需要时另提变更。

### 6. 路径沙箱的 Windows 规则

1. **名称校验。** Windows 上请求路径的每一段和新建条目的名称，除现有规则外再拒绝：`\`、`:`、`<>"|?*`、0x01 到 0x1F 的控制字符、以 `.` 或空格结尾的名称、设备名（`CON`、`PRN`、`AUX`、`NUL`、`COM0` 到 `COM9`、`LPT0` 到 `LPT9`，含上标数字 `¹²³` 的写法，不区分大小写，带任何扩展名都算）。违反时路径沙箱抛 `INVALID_NAME`，接口返回新错误码 `INVALID_NAME`（400），前端提示列出不能用的字符和保留名称，与只显示“请求的内容不正确”的 `INVALID_REQUEST` 区分开。磁盘上已有的、名称违反这些规则的条目（如 WSL 创建的）照常列出，但无法通过接口操作。
2. **打开文件时不跟随符号链接。** Linux 继续用 `O_NOFOLLOW | O_NONBLOCK`。Windows 上先 `lstat`，是符号链接或目录联接时拒绝；再打开，用 `handle.stat({ bigint: true })` 的 `dev`、`ino` 与 `lstat` 的结果比较，不一致说明两步之间路径被替换，关闭句柄并拒绝。新建文件用的 `O_CREAT | O_EXCL` 在 Windows 上遇到已存在的链接同样失败，不需要额外处理。Windows 文件系统里没有 FIFO，不需要 `O_NONBLOCK`。
3. **内部目录名。** Windows 上 `.la-trash`、`.la-uploads` 与请求路径段比较时不区分大小写。
4. **8.3 短名。** 短名总含 `~`。Windows 上请求路径和新建名称里含 `~` 的段，若条目存在、但所在文件夹的 `readdir` 结果里没有这个名字（不区分大小写），就是经短名到达的：解析时按不存在处理（`NOT_FOUND`），作为新建位置时返回 `ALREADY_EXISTS`。只检查名称本身、不看 `realpath` 的结果，这样经短名到达的符号链接也能按链接自己的名字匹配排除规则。
5. **盘符根和 UNC 根。** `isWithin` 在父路径已以分隔符结尾时不再追加分隔符，两个平台共用。
6. **系统占用的文件。** 列目录、搜索和遍历时，`lstat` 返回 `EINVAL`、`EBUSY`、`EPERM`、`EACCES` 的条目作为 `other` 列出，大小和修改时间记为 0（实测 Node 对 `pagefile.sys` 返回 `EINVAL`），不让整个请求失败；两个平台共用。
7. **被其他程序占用。** 改名、移动、删除、写入遇到 `EBUSY` 时返回新错误码 `ENTRY_BUSY`（409），前端三份语言包增加对应文案。`EPERM`、`EACCES` 仍为 `PERMISSION_DENIED`。
8. **只改大小写的改名。** 新位置与源条目在同一文件夹、名称按平台规则相等（Windows 不区分大小写），且 `dev`、`ino` 相同时，直接 `rename`，不报 `ALREADY_EXISTS`；两个平台共用。要求名称相等，是为了不把指向同一 inode 的硬链接当成同一条目。
9. **符号链接和目录联接。** Node 在 Windows 上把目录联接也报告为符号链接，`realpath` 会解析它们，越界和排除检查不变。Node 的接口区分不了目录联接和符号链接，复制时一律按目标类型创建 `file` 或 `dir` 类型的符号链接；指向文件夹的链接遇到 `EPERM`（未开启开发者模式且不是管理员）时改建目录联接，它不需要特权，相对目标会换算成绝对路径。仍然失败时返回新错误码 `SYMLINK_NOT_PERMITTED`（403），前端有对应文案。
10. **文件权限位。** Windows 上 `mode`、`chown` 不起作用，密钥和配置的保护依赖目录的 NTFS ACL。README 建议把整个目录放在只有运行用户能读的位置（如用户目录下），不放在 `C:\` 根或共享目录里。
11. **隐藏属性。** Node 读不到 Windows 的隐藏、系统属性，带这些属性的文件照常列出；需要隐藏时用排除规则。

### 7. 构建、测试与发布

1. `build-executable.mjs` 接受目标参数：`linux-x64` 输出 `la-manager`，`win-x64` 输出 `la-manager.exe`，仍以 `--no-bytecode` 打包。`@yao-pkg/pkg-fetch` 3.6.8 提供 v24.22.3 的 win-x64 基础二进制。实测在 Windows 上交叉打包出的 `la-manager.exe` 能用 `passwd` 写入密码哈希，启动后读取配置、提供前端页面，登录、列目录、新建、改名、下载、移入回收站正常。
2. 新增 `scripts/build-windows-zip.mjs` 和根脚本 `pnpm build:windows`，按第 2 节组装目录并压缩为 zip。在 Linux 上交叉打包，不需要 Windows 构建机。
3. CI 增加 `windows-latest` 任务跑 `pnpm test`。GitHub 的 Windows 运行器以管理员运行，符号链接用例可以执行；依赖 Unix 权限位的用例在 Windows 上跳过，只适用于 Windows 的规则（第 6 节）只在 Windows 上测。测试文件可以判断 `process.platform`，平台层的限制只针对 `apps/server/src`。
4. 发布工作流在同一个 `vX.Y.Z` tag 上同时构建 deb 和 zip，放进同一个草稿 Release。可执行文件不做代码签名，首次运行时 SmartScreen 会提示“未知发布者”，README 写明处理方法。

### 8. 不做

安装程序（MSI、Inno Setup）、内置的 Windows 服务注册、开机自启、托盘图标、自动更新、代码签名、arm64、命名管道监听、读取或修改 NTFS ACL、读取隐藏属性、`passwd` 按 Windows 界面语言选择提示语言（Windows 上设置 `LANG` 环境变量可以切换）。

## 理由

- nginx、PHP 的 Windows 版都以 zip 分发，Windows 上的服务端用户熟悉“解压、改配置、控制台运行、需要时用第三方工具注册服务”的流程；项目不必维护安装程序和服务代码。
- 便携布局需要默认路径跟随可执行文件、配置里能写相对路径，否则用户解压后还要改多处绝对路径。
- 路径沙箱是安全边界。Windows 上的分隔符、备用数据流、设备名、大小写和短名都能让同一个文件有多种写法，必须在沙箱里统一处理，否则排除规则和内部目录可以被绕过。
- 用 `lstat` 加 `dev`、`ino` 比较代替 `O_NOFOLLOW`，只依赖 Node 的公开接口，不需要原生模块，符合[约束](../requirements/constraints.md)。
- 平台层只放值和纯函数，`node:fs` 仍只在沙箱里处理用户路径，现有的 ESLint 限制和审查范围不变。
- 在 Linux 上交叉打包，发布仍只用一台 `ubuntu-22.04` 运行器；Windows 运行器只用来跑测试。

## 影响

- 好处：Windows 用户解压即可使用；平台差异集中在 `platform/`，以后支持 Android 时只加实现；第 6 节第 6、8 条同时修正 Linux 上目录里有不可读条目时整个列表失败、大小写不敏感的文件系统上无法只改大小写的问题。
- 代价：路径沙箱多出一组 Windows 规则和用例，Windows 上路径段含 `~` 时多一次 `readdir`，大目录里的这类操作变慢。
- 代价：Windows 上 `lstat` 和打开之间仍有极短的窗口，靠 `dev`、`ino` 比较发现替换；ReFS 的 128 位文件 ID 在 Node 中可能被截断，那里的比较还没测。
- 代价：新增错误码 `INVALID_NAME`、`ENTRY_BUSY`、`SYMLINK_NOT_PERMITTED`，三份语言包都要加文案；接口文档同步。
- 代价：发布多一个产物，Node 安全更新时 deb 和 zip 都要重新发布。

## 替代方案

| 方案 | 没采用的原因 |
| --- | --- |
| MSI 或 Inno Setup 安装包 | 要维护安装、卸载、升级和服务注册逻辑；目标用户更习惯 nginx、PHP 式的 zip |
| 内置 Windows 服务（如 node-windows） | 需要额外依赖或原生代码；WinSW、NSSM 已能完成，且部署方可以自选 |
| 配置放在 `%ProgramData%\la-manager\` | 需要安装步骤和管理员权限才能创建，违背便携定位 |
| 只在 Windows 上允许相对路径 | 同一份配置在两个平台上含义不同；统一按配置文件目录解析更好理解，Linux 的绝对路径配置不受影响 |
| 在 Windows 上禁止所有符号链接和目录联接 | 用户目录里常见目录联接（如 OneDrive、开发工具创建的），一律禁止影响正常使用；越界检查已能处理 |
| Windows 上监听命名管道 | Windows 上常见的反向代理都能连本机 TCP；命名管道的权限控制还要额外设计 |
| 在 Windows 构建机上打包 | 多一台运行器；pkg 以 `--no-bytecode` 打包时可以从 Linux 交叉生成 Windows 可执行文件 |
