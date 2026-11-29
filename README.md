<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="assets/logo-light.webp" />
  <img alt="λ-manager" src="assets/logo-light.webp" height="128" />
</picture>

Single-user web file manager for Linux servers, with a portable Windows build

[![Release](https://img.shields.io/github/v/release/Lambholl/la-manager?style=flat-square&label=release)](https://github.com/Lambholl/la-manager/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Lambholl/la-manager/total?style=flat-square&logo=github)](https://github.com/Lambholl/la-manager/releases)
[![License](https://img.shields.io/github/license/Lambholl/la-manager?style=flat-square)](LICENSE)

[Download](#download) · [Quick Start](#quick-start) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting) · [Development](docs/development.md)

English | [简体中文](README.zh-CN.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshot-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshot-light.webp" />
  <img alt="λ-manager file list" src="assets/screenshot-light.webp" />
</picture>

## Features

- **Multi-directory management**: Browse, search, move, copy, rename, and delete files across one or more configured directories, with a trash bin for recovery.
- **Public directories & temporary links**: Expose chosen directories for read-only visitor access with direct URLs, or create expiring download links for private files.
- **Uploads & downloads**: Upload files and folders, stream large files, and download folders or selections as `.zip` archives.
- **In-browser preview & editing**: Preview images, audio, video, PDF, and Markdown files, and edit text files directly in the browser.
- **Zero-database setup**: Single administrator account configured in one TOML file, with built-in English, Japanese, and Simplified Chinese UI.

## Download

Download from [GitHub Releases](https://github.com/Lambholl/la-manager/releases/latest).

| System | Requirement | Package |
| --- | --- | --- |
| Linux `amd64` | `libc6 >= 2.28` (Debian 12+, Ubuntu 22.04+) | `la-manager-<version>-linux-amd64.deb` |
| Windows x64 | Windows 10 or Windows Server 2016 and later | `la-manager-<version>-windows-x64.zip` |

## Quick Start

1. Install the package (creates user `la-manager`, `/etc/la-manager/config.toml`, `/var/lib/la-manager`, and `/srv/files`; service stays stopped until configured):

   ```bash
   sudo apt install ./la-manager-<version>-linux-amd64.deb
   ```

2. Set the login password:

   ```bash
   sudo la-manager passwd
   ```

3. Edit `/etc/la-manager/config.toml` to configure `[[roots]]`. For any path outside `/srv/files`, grant systemd write access (single space-separated `ReadWritePaths=` line):

   ```bash
   sudo systemctl edit la-manager
   ```

   ```ini
   [Service]
   ReadWritePaths=/data/files /srv/media
   ```

   Ensure the `la-manager` user can access those directories on disk, then start the service:

   ```bash
   sudo systemctl start la-manager
   ```

4. Configure a TLS reverse proxy in front of `la-manager` (see [Reverse Proxy](#reverse-proxy)).

## Configuration

- Default config file: `/etc/la-manager/config.toml` on Linux, `config.toml` next to `la-manager.exe` on Windows. Use `-c <path>` or `LA_MANAGER_CONFIG` for another file; `-c` wins.
- Relative paths are resolved from the config file's directory.
- Restart after edits. Template: [config.example.toml](config.example.toml).

### Top-level & `[server]`

| Key | Default | Format / Behavior |
| --- | --- | --- |
| `allowSymlinkOutsideRoot` | `false` | Checks resolved `realpath`; set `true` to follow symlink targets outside their root |
| `exclude` | `[]` | `.gitignore` patterns; exclude certain dirs or files (e.g. `.git/`) |
| `server.listen` | required | `unix:/abs/path`, `host:port`, or `[IPv6]:port`. Unix sockets are created mode `0666`; Windows supports TCP only |
| `server.trustedProxies` | `[]` | IP or CIDR (`addr/prefix`); required to trust `X-Forwarded-For` and `X-Forwarded-Proto` (`["127.0.0.1", "::1"]` in example). Unix socket peers are always trusted |
| `server.publicUrl` | unset | Valid URL (`https://files.example.com`); overrides `Host` / `X-Forwarded-Proto` when generating `/dl/...` links |
| `server.dataDir` | required | Directory storing auto-generated `session.key` and `download-link.key` (`/var/lib/la-manager` in example) |
| `server.allowHttpLogin` | `false` | Omits `Secure` cookie attribute for plain-HTTP local testing |

### `[auth]`, `[trash]`, `[visitor]`, `[downloadLinks]`, `[editor]`, `[upload]`

| Key | Default | Format / Behavior |
| --- | --- | --- |
| `auth.username` | `"admin"` | Non-empty string |
| `auth.passwordHash` | `""` | Scrypt hash from `sudo la-manager passwd`; empty string disables login |
| `trash.isEnabled` | `true` | Moves deleted items to `<root>/.la-trash/` (hidden from listing; requires writable root) |
| `visitor.allowSearch` | `false` | IP rate-limited; applies to `isPublic` roots |
| `visitor.allowArchive` | `false` | IP rate-limited `.zip` downloads; applies to `isPublic` roots |
| `visitor.allowIndexing` | `false` | Whether to block search engine crawling and indexing; changes `/robots.txt` automatically |
| `downloadLinks.ttlHours` | `24` | Positive number |
| `editor.maxFileSizeMiB` | `5` | Positive number (UTF-8 files only) |
| `upload.maxFileSizeMiB` | unset | Positive number; omit for unlimited |
| `upload.chunkSizeMiB` | `8` | Positive number; reverse proxy body limit must exceed this |

### `[[roots]]`

At least one entry is required.

| Key | Default | Format / Behavior |
| --- | --- | --- |
| `name` | required | Unique string matching `^[A-Za-z0-9][A-Za-z0-9._-]*$` (used in `/browse/<name>` and `/f/<name>/...`) |
| `path` | required | Directory path. Windows pattern: `'D:\share'` |
| `isPublic` | `false` | Enables unauthenticated read-only access and direct links (`/f/<name>/<path>`) |
| `exclude` | `[]` | `.gitignore` patterns merged with top-level `exclude` |

### Reverse Proxy

`la-manager` speaks HTTP even on a Unix socket—use `proxy_pass`, not `fastcgi_pass`. Below is an Nginx example:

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

    # Must exceed upload.chunkSizeMiB (default 8 MiB)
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

- For TCP (`listen = "127.0.0.1:9000"`), replace the `upstream` server with `127.0.0.1:9000`.
- If the `server` block also defines regex static locations (e.g. `location ~* \.(css|js|svg)$`), add `location ^~ /assets/ { proxy_pass http://la_manager; ... }` so Nginx does not intercept `/assets/`.

## Troubleshooting

**502 Bad Gateway (`upstream sent unsupported FastCGI protocol version: 72`)**  
Configured with `fastcgi_pass` instead of HTTP `proxy_pass`.

**`PERMISSION_DENIED` on writes**  
Check `systemctl show -p ReadWritePaths la-manager` includes the root path, and verify filesystem permissions for the `la-manager` user.

**HTTP 413 on uploads**  
Set `client_max_body_size` larger than `upload.chunkSizeMiB` (`0` disables the limit) and `proxy_request_buffering off;`.

**Generated links use `http://` or drop non-standard ports**  
Pass `Host $http_host` and `X-Forwarded-Proto $scheme` from an IP in `server.trustedProxies` (or a Unix socket), or set `server.publicUrl`.

**Login redirects back to `/login`**  
`allowHttpLogin = false` sets `Secure` on session cookies. Serve over HTTPS with `X-Forwarded-Proto: https`, or set `allowHttpLogin = true` for plain-HTTP LAN deployment.

**Windows: the server exits right after start with a listen error**  
Another program is using port, or Windows has reserved it (check with `netsh interface ipv4 show excludedportrange protocol=tcp`). Change the port in `server.listen`.

## Development

Build, local setup, and test instructions: [Development Guide](docs/development.md).

## License

[GNU AGPL v3.0](LICENSE)
