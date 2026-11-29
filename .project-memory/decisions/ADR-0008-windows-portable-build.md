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

accepted，已实施。

## 替代关系

| 被替代的 ADR | 原路径 | 原因 |
| --- | --- | --- |
| 无 | 无 | 补充 [ADR-0005](ADR-0005-deb-packaging-with-embedded-node.md) 的发布产物和 [ADR-0006](ADR-0006-file-access-boundary.md) 第 2 条在 Windows 上的做法 |

## 背景

Windows 版用于个人电脑或局域网内的小型服务器：zip 解压后在控制台运行，不带安装程序和系统服务，注册服务交给第三方工具。

Windows 与 Linux 的以下差异影响默认路径、关闭方式和路径沙箱：

| 方面 | Windows 上的情况 |
| --- | --- |
| 打开文件 | `constants.O_NOFOLLOW`、`O_NONBLOCK` 为 `undefined`，按位或后不报错，不能靠它们拒绝最后一级的符号链接 |
| 条目名称 | `\` 也是路径分隔符，`:` 打开 NTFS 备用数据流，`CON`、`NUL` 等是设备名，名称末尾的点和空格会被去掉 |
| 大小写和短名 | NTFS 不区分大小写，`.LA-TRASH` 和 8.3 短名（如 `LA-TRA~1`）都指向 `.la-trash`。用户配置的排除规则由 `ignore` 库匹配，默认不区分大小写 |
| 盘符根和 UNC 根 | `D:\` 这类根路径本身以分隔符结尾 |
| 系统占用的文件 | 盘符根下的 `pagefile.sys` 等文件 `lstat` 失败（`EINVAL`、`EBUSY`） |
| 符号链接 | 目录联接也报告为符号链接；创建符号链接需要管理员或开发者模式，否则得到 `EPERM` |
| 关闭信号 | 没有 `SIGTERM`；Ctrl+C 发 `SIGINT`，Ctrl+Break 发 `SIGBREAK`，关闭控制台窗口发 `SIGHUP` |
| 文件权限 | `0o600`、`0o700` 和 `chown` 不起作用，文件权限取决于所在目录的 NTFS ACL |
| 区域 | 通常没有 `LC_ALL`、`LANG`，`passwd` 的提示为英语 |

## 决定

### 1. 定位与支持范围

1. Windows 版是便携 zip：解压即可运行，不写注册表，不装服务，不需要管理员权限。功能与 Linux 版相同，服务以当前登录用户运行，能访问的文件由该用户的权限决定。
2. 使用场景是个人电脑和局域网。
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

默认路径由平台层给出，环境变量优先：

| 项 | 环境变量 | Linux 默认 | Windows 默认 |
| --- | --- | --- | --- |
| 配置文件 | `LA_MANAGER_CONFIG` | `/etc/la-manager/config.toml` | 可执行文件所在目录的 `config.toml` |
| 前端文件 | `LA_MANAGER_WEB_DIR` | `/usr/lib/la-manager/web` | 可执行文件所在目录的 `web\` |

可执行文件所在目录取 `dirname(process.execPath)`。命令行参数 `-c <配置文件路径>` 优先于环境变量，两个平台都支持。

升级时用新版本的 `la-manager.exe` 和 `web\` 覆盖旧文件，保留 `config.toml`、`data\` 和根目录。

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

4. 示例配置里 Windows 路径用 TOML 单引号字符串（`'D:\share'`），反斜杠不需要转义；README 的 `[[roots]].path` 说明里写有这种写法。

### 4. 运行与停止

1. 在命令提示符、PowerShell 或 Windows Terminal 中运行 `la-manager.exe passwd` 设置密码，再运行 `la-manager.exe` 启动，日志输出到控制台。Git Bash 的 mintty 对原生程序不是 TTY，`passwd` 在那里无法隐藏输入。
2. Windows 上处理 `SIGINT`（Ctrl+C）、`SIGBREAK`（Ctrl+Break）和 `SIGHUP`（关闭控制台窗口），三者都正常关闭服务；Linux 处理 `SIGINT`、`SIGTERM`。信号列表由平台层给出。
3. 双击 `la-manager.exe` 时控制台窗口随进程一起关闭，启动失败的报错会一闪而过。Windows 上启动失败且标准输入是 TTY 时，打印报错后等待回车再退出。
4. 注册为 Windows 服务由部署方用 WinSW、NSSM 等第三方工具完成，项目不附带；服务包装工具要以发送 Ctrl+C 的方式停止进程，服务才能正常关闭。

### 5. 平台层

1. 平台层在 `apps/server/src/platform/`。`index.ts` 在加载时按 `process.platform` 选出 `linux.ts` 或 `win32.ts` 的实现，其他模块只从 `index.ts` 取值，不判断 `process.platform`。未知平台按 Linux 处理。
2. 平台层只提供不触碰用户路径的值和纯函数：默认配置文件路径、默认前端目录、关闭信号列表、是否支持 Unix socket、是否有 `O_NOFOLLOW`、条目名称校验、内部目录名比较、复制链接时用的链接类型判断。
3. 需要对用户路径调用 `node:fs` 的分支（打开文件、复制链接）留在 `apps/server/src/sandbox/`，按平台层给出的值分支。这样 [ADR-0006](ADR-0006-file-access-boundary.md) 第 4 条（只有路径沙箱导入 `node:fs` 处理用户路径）不变。
4. 平台层不提供文件所有者、权限显示和磁盘空间，需要时另提变更。

### 6. 路径沙箱的 Windows 规则

1. **名称校验。** Windows 上请求路径的每一段和新建条目的名称，除两个平台共同的规则外再拒绝：`\`、`:`、`<>"|?*`、0x01 到 0x1F 的控制字符、以 `.` 或空格结尾的名称、设备名（`CON`、`PRN`、`AUX`、`NUL`、`COM0` 到 `COM9`、`LPT0` 到 `LPT9`，含上标数字 `¹²³` 的写法，不区分大小写，带任何扩展名都算）。违反时路径沙箱抛 `INVALID_NAME`，接口返回 `INVALID_NAME`（400），前端提示列出不能用的字符和保留名称。磁盘上已有的、名称违反这些规则的条目（如 WSL 创建的）照常列出，但无法通过接口操作。
2. **打开文件时不跟随符号链接。** Linux 用 `O_NOFOLLOW | O_NONBLOCK`。Windows 上先 `lstat`，是符号链接或目录联接时拒绝；再打开，用 `handle.stat({ bigint: true })` 的 `dev`、`ino` 与 `lstat` 的结果比较，不一致说明两步之间路径被替换，关闭句柄并拒绝。新建文件用的 `O_CREAT | O_EXCL` 在 Windows 上遇到已存在的链接同样失败，不需要额外处理。Windows 文件系统里没有 FIFO，不需要 `O_NONBLOCK`。
3. **内部目录名。** Windows 上 `.la-trash`、`.la-uploads` 与请求路径段比较时不区分大小写。
4. **8.3 短名。** 短名总含 `~`。Windows 上请求路径和新建名称里含 `~` 的段，若条目存在、但所在文件夹的 `readdir` 结果里没有这个名字（不区分大小写），就是经短名到达的：解析时按不存在处理（`NOT_FOUND`），作为新建位置时返回 `ALREADY_EXISTS`。只检查名称本身、不看 `realpath` 的结果，这样经短名到达的符号链接也能按链接自己的名字匹配排除规则。
5. **盘符根和 UNC 根。** `isWithin` 在父路径已以分隔符结尾时直接拿它作前缀比较，两个平台共用。
6. **系统占用的文件。** 列目录、搜索和遍历时，`lstat` 返回 `EINVAL`、`EBUSY`、`EPERM`、`EACCES` 的条目作为 `other` 列出，大小和修改时间记为 0（实测 Node 对 `pagefile.sys` 返回 `EINVAL`），不让整个请求失败；两个平台共用。
7. **被其他程序占用。** 改名、移动、删除、写入遇到 `EBUSY` 时返回 `ENTRY_BUSY`（409），前端有对应文案。`EPERM`、`EACCES` 为 `PERMISSION_DENIED`。
8. **只改大小写的改名。** 新位置与源条目在同一文件夹、名称按平台规则相等（Windows 不区分大小写），且 `dev`、`ino` 相同时，直接 `rename`，不报 `ALREADY_EXISTS`；两个平台共用。要求名称相等，是为了不把指向同一 inode 的硬链接当成同一条目。
9. **符号链接和目录联接。** Node 在 Windows 上把目录联接也报告为符号链接，`realpath` 会解析它们，越界和排除检查不变。Node 的接口区分不了目录联接和符号链接，复制时一律按目标类型创建 `file` 或 `dir` 类型的符号链接；指向文件夹的链接遇到 `EPERM`（未开启开发者模式且不是管理员）时改建目录联接，它不需要特权，相对目标会换算成绝对路径。仍然失败时返回 `SYMLINK_NOT_PERMITTED`（403），前端有对应文案。
10. **文件权限位。** Windows 上 `mode`、`chown` 不起作用，密钥和配置的保护依赖目录的 NTFS ACL，README 的 `server.dataDir` 说明里写有这一点。
11. **隐藏属性。** Node 读不到 Windows 的隐藏、系统属性，带这些属性的文件照常列出；需要隐藏时用排除规则。

### 7. 构建、测试与发布

1. `build-executable.mjs` 接受目标参数：`linux-x64` 输出 `la-manager`，`win-x64` 输出 `la-manager.exe`，都以 `--no-bytecode` 打包。`@yao-pkg/pkg-fetch` 3.6.8 提供 v24.22.3 的 win-x64 基础二进制。实测在 Windows 上交叉打包出的 `la-manager.exe` 能用 `passwd` 写入密码哈希，启动后读取配置、提供前端页面，登录、列目录、新建、改名、下载、移入回收站正常。
2. `scripts/build-windows-zip.mjs`（入口 `pnpm build:windows`）按第 2 节组装目录并压缩为 zip。脚本只用 Node 自带的 `zlib` 写 zip，不依赖系统的压缩工具；发布时在 Linux 上交叉打包，不需要 Windows 构建机。实测用 PowerShell 的 `Expand-Archive` 解压后，从其他目录启动 `la-manager.exe` 能读取同目录的配置和前端，首次启动创建 `data\`，`passwd`、登录、新建文件夹正常，不合法名称显示 `INVALID_NAME` 的提示。
3. CI 在 `windows-latest` 上跑 `pnpm test`。GitHub 的 Windows 运行器以管理员运行，符号链接用例可以执行；依赖 Unix 权限位的用例在 Windows 上跳过，只适用于 Windows 的规则（第 6 节）只在 Windows 上测。测试文件可以判断 `process.platform`，平台层的限制只针对 `apps/server/src`。
4. 发布工作流在同一个 `vX.Y.Z` tag 上同时构建 deb 和 zip，放进同一个草稿 Release。可执行文件不做代码签名，首次运行时 SmartScreen 会提示“未知发布者”。

### 8. 不做

安装程序（MSI、Inno Setup）、内置的 Windows 服务注册、开机自启、托盘图标、自动更新、代码签名、arm64、命名管道监听、读取或修改 NTFS ACL、读取隐藏属性、`passwd` 按 Windows 界面语言选择提示语言（Windows 上设置 `LANG` 环境变量可以切换）。

## 理由

- 便携 zip 解压、改配置后即可在控制台运行，需要时由部署方用第三方工具注册服务；项目不必维护安装程序和服务代码。
- 便携布局需要默认路径跟随可执行文件、配置里能写相对路径，否则用户解压后还要改多处绝对路径。
- 路径沙箱是安全边界。Windows 上的分隔符、备用数据流、设备名、大小写和短名都能让同一个文件有多种写法，必须在沙箱里统一处理，否则排除规则和内部目录可以被绕过。
- 用 `lstat` 加 `dev`、`ino` 比较代替 `O_NOFOLLOW`，只依赖 Node 的公开接口，不需要原生模块，符合[约束](../requirements/constraints.md)。
- 平台层只放值和纯函数，`node:fs` 只在沙箱里处理用户路径，ESLint 限制和审查范围两个平台相同。
- 在 Linux 上交叉打包，发布只用一台 `ubuntu-22.04` 运行器；Windows 运行器只用来跑测试。

## 影响

- 好处：Windows 用户解压即可使用；平台差异集中在 `platform/`，以后支持 Android 时只加实现；第 6 节第 6、8 条在 Linux 上同样生效：目录里有不可读条目时其余条目照常列出，大小写不敏感的文件系统上可以只改大小写。
- 代价：路径沙箱多出一组 Windows 规则和用例，Windows 上路径段含 `~` 时多一次 `readdir`，大目录里的这类操作变慢。
- 代价：Windows 上 `lstat` 和打开之间仍有极短的窗口，靠 `dev`、`ino` 比较发现替换；ReFS 的 128 位文件 ID 在 Node 中可能被截断，那里的比较还没测。
- 代价：多出错误码 `INVALID_NAME`、`ENTRY_BUSY`、`SYMLINK_NOT_PERMITTED`，三份语言包和接口文档都要维护。
- 代价：发布多一个产物，Node 安全更新时 deb 和 zip 都要重新发布。

## 替代方案

| 方案 | 没采用的原因 |
| --- | --- |
| MSI 或 Inno Setup 安装包 | 要维护安装、卸载、升级和服务注册逻辑 |
| 内置 Windows 服务（如 node-windows） | 需要额外依赖或原生代码；WinSW、NSSM 已能完成，且部署方可以自选 |
| 配置放在 `%ProgramData%\la-manager\` | 需要安装步骤和管理员权限才能创建，违背便携定位 |
| 只在 Windows 上允许相对路径 | 同一份配置在两个平台上含义不同；统一按配置文件目录解析更好理解，Linux 的绝对路径配置不受影响 |
| 在 Windows 上禁止所有符号链接和目录联接 | 用户目录里常见目录联接（如 OneDrive、开发工具创建的），一律禁止影响正常使用；越界检查已能处理 |
| Windows 上监听命名管道 | Windows 上常见的反向代理都能连本机 TCP；命名管道的权限控制还要额外设计 |
| 在 Windows 构建机上打包 | 多一台运行器；pkg 以 `--no-bytecode` 打包时可以从 Linux 交叉生成 Windows 可执行文件 |
