<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="assets/logo-light.webp" />
  <img alt="λ-manager" src="assets/logo-light.webp" height="128" />
</picture>

面向 Linux 服务器的 Web 文件管理器，另有 Windows 便携版

[![Release](https://img.shields.io/github/v/release/Lambholl/la-manager?style=flat-square&label=release)](https://github.com/Lambholl/la-manager/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Lambholl/la-manager/total?style=flat-square&logo=github)](https://github.com/Lambholl/la-manager/releases)
[![License](https://img.shields.io/github/license/Lambholl/la-manager?style=flat-square)](LICENSE)

[下载](#下载) · [快速上手](#快速上手) · [配置说明](#配置说明) · [常见问题](#常见问题) · [开发指南](docs/development.md)

[English](README.md) | 简体中文

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshot-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshot-light.webp" />
  <img alt="λ-manager 文件列表" src="assets/screenshot-light.webp" />
</picture>

## 功能

- **多目录文件管理**：在一个或多个服务器目录间浏览、搜索、移动、复制、重命名和删除文件，支持通过回收站还原误删内容。
- **公开目录与临时分享**：将指定目录设为访客只读并提供直链，或为私有文件创建带有效期的下载链接。
- **上传与打包下载**：支持上传文件和文件夹、流式下载大文件，以及将多个项目或文件夹打包为 `.zip` 下载。
- **在线预览与编辑**：在浏览器中预览图片、音视频、PDF 和 Markdown，并支持在线编辑文本文件。
- **零数据库部署**：单管理员账号与全部配置集中在一个 TOML 文件中，界面内置简体中文、英语和日语。

## 下载

前往 [GitHub Releases](https://github.com/Lambholl/la-manager/releases/latest) 下载。

| 系统 | 运行要求 | 安装包 |
| --- | --- | --- |
| Linux `amd64` | `libc6 >= 2.28`（Debian 12+、Ubuntu 22.04+） | `la-manager-<version>-linux-amd64.deb` |
| Windows x64 | Windows 10、Windows Server 2016 及以上 | `la-manager-<version>-windows-x64.zip` |

## 快速上手

1. 安装软件包（自动创建用户 `la-manager`、`/etc/la-manager/config.toml`、`/var/lib/la-manager` 和 `/srv/files`；服务在配置前不会启动）：

   ```bash
   sudo apt install ./la-manager-<version>-linux-amd64.deb
   ```

2. 设置管理员密码：

   ```bash
   sudo la-manager passwd
   ```

3. 编辑 `/etc/la-manager/config.toml` 配置 `[[roots]]`。若根目录位于 `/srv/files` 之外，需通过 `systemctl edit` 补充写权限（多个路径用空格分隔写在同一行）：

   ```bash
   sudo systemctl edit la-manager
   ```

   ```ini
   [Service]
   ReadWritePaths=/data/files /srv/media
   ```

   确认 `la-manager` 用户对上述目录拥有文件系统访问权限后启动服务：

   ```bash
   sudo systemctl start la-manager
   ```

4. 在 `la-manager` 前配置启用 TLS 的反向代理（见[反向代理](#反向代理)）。

## 配置说明

- 默认配置文件：Linux 为 `/etc/la-manager/config.toml`，Windows 为 `la-manager.exe` 旁的 `config.toml`。用 `-c <路径>` 或 `LA_MANAGER_CONFIG` 指定其他文件，`-c` 优先。
- 相对路径从配置文件所在目录算起。
- 修改后重启生效。模板见 [config.example.toml](config.example.toml)。

### 顶层配置与 `[server]`

| 配置项 | 默认值 | 格式与说明 |
| --- | --- | --- |
| `allowSymlinkOutsideRoot` | `false` | 检查解析后的 `realpath`，设为 `true` 时允许跟随指向根目录外的符号链接 |
| `exclude` | `[]` | `.gitignore` 格式，排除指定目录或文件（例如 `[".git/"]`） |
| `server.listen` | 必填 | `unix:/绝对路径`、`主机:端口` 或 `[IPv6]:端口`。Unix 套接字会以 `0666` 权限创建；Windows 上只支持 TCP |
| `server.trustedProxies` | `[]` | IP 或 CIDR（`地址/前缀`），仅可信来源会读取 `X-Forwarded-For` 与 `X-Forwarded-Proto`（示例为 `["127.0.0.1", "::1"]`）；Unix 套接字始终受信任 |
| `server.publicUrl` | 未设置 | 完整 URL（`https://files.example.com`），用于覆盖自动推导的 `/dl/...` 下载链接前缀 |
| `server.dataDir` | 必填 | 目录，存放自动生成的 `session.key` 与 `download-link.key`（示例为 `/var/lib/la-manager`） |
| `server.allowHttpLogin` | `false` | 为 `true` 时不附加 Cookie 的 `Secure` 标记，仅用于本地纯 HTTP 测试 |

### `[auth]`、`[trash]`、`[visitor]`、`[downloadLinks]`、`[editor]`、`[upload]`

| 配置项 | 默认值 | 格式与说明 |
| --- | --- | --- |
| `auth.username` | `"admin"` | 管理员用户名，非空字符串 |
| `auth.passwordHash` | `""` | 通过 `sudo la-manager passwd` 生成的 scrypt 哈希；留空时禁用登录 |
| `trash.isEnabled` | `true` | 开启回收站，删除时移至 `<根目录>/.la-trash/`（列表中隐藏，要求根目录可写） |
| `visitor.allowSearch` | `false` | 允许访客搜索 `isPublic` 根目录（按 IP 限流） |
| `visitor.allowArchive` | `false` | 允许访客从 `isPublic` 根目录打包下载 `.zip`（按 IP 限流） |
| `visitor.allowIndexing` | `false` | 允许搜索引擎收录；自动更改 `robots.txt` |
| `downloadLinks.ttlHours` | `24` | 签名下载链接有效期（小时），正数 |
| `editor.maxFileSizeMiB` | `5` | 在线编辑最大文件大小（MiB），正数（仅 UTF-8 文本） |
| `upload.maxFileSizeMiB` | 未设置 | 单文件上传上限（MiB），正数；省略则不限制 |
| `upload.chunkSizeMiB` | `8` | 上传分片大小（MiB），正数；反向代理的请求体限制必须大于该值 |

### `[[roots]]`

至少配置一项。

| 配置项 | 默认值 | 格式与说明 |
| --- | --- | --- |
| `name` | 必填 | 唯一名称，匹配 `^[A-Za-z0-9][A-Za-z0-9._-]*$`（用于 `/browse/<name>` 与 `/f/<name>/...`） |
| `path` | 必填 | 目录路径。Windows 格式：`'D:\share'` |
| `isPublic` | `false` | 允许未登录访客只读访问并启用 `/f/<name>/<路径>` 直链 |
| `exclude` | `[]` | 当前根目录的 `.gitignore` 排除规则（与顶层 `exclude` 合并生效） |

### 反向代理

`la-manager` 使用 HTTP 协议（包括 Unix 套接字监听），Nginx 中必须使用 `proxy_pass` 而非 `fastcgi_pass`：

```nginx
upstream la_manager {
    server unix:/run/la-manager/la-manager.sock;
    keepalive 16;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name files.example.com;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    # 必须大于 upload.chunkSizeMiB（默认 8 MiB）
    client_max_body_size 0;

    location / {
        proxy_pass http://la_manager;
        proxy_http_version 1.1;
        proxy_set_header Connection "";

        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_request_buffering off;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

- 改用 TCP 监听（如 `listen = "127.0.0.1:9000"`）时，将 `upstream` 中的地址替换为 `127.0.0.1:9000`。
- 若同一 `server` 块还匹配了静态资源正则（如 `location ~* \.(css|js|svg)$`），需补充 `location ^~ /assets/ { proxy_pass http://la_manager; ... }`，防止 Nginx 拦截前端 `/assets/` 资源。

## 常见问题

**502 Bad Gateway（`upstream sent unsupported FastCGI protocol version: 72`）**  
错误使用了 `fastcgi_pass`，需改为 HTTP `proxy_pass`。

**写操作返回 `PERMISSION_DENIED`**  
检查 `systemctl show -p ReadWritePaths la-manager` 是否包含目标根目录，并确认 `la-manager` 用户有对应目录的读写权限。

**上传返回 HTTP 413**  
将 Nginx 的 `client_max_body_size` 调至大于 `upload.chunkSizeMiB`（`0` 为不限），并配置 `proxy_request_buffering off;`。

**下载链接变为 `http://` 或丢失非标准端口**  
确认传递了 `Host $http_host` 和 `X-Forwarded-Proto $scheme` 且代理在 `server.trustedProxies` 中（或通过 Unix 套接字连接），或者直接设置 `server.publicUrl`。

**登录后跳回 `/login`**  
`allowHttpLogin = false` 时 Cookie 带 `Secure` 属性。请通过 HTTPS 访问并传递 `X-Forwarded-Proto: https`，或在本地局域网部署时将 `allowHttpLogin` 设为 `true`。

**Windows 上启动后立即退出，提示无法监听**  
端口被其他程序占用，或被 Windows 保留（用 `netsh interface ipv4 show excludedportrange protocol=tcp` 查看）。修改 `server.listen` 中的端口。

## 开发

构建、本地运行与测试说明见[开发指南](docs/development.md)。

## 许可证

[GNU AGPL v3.0](LICENSE)
