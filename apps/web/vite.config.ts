import { createReadStream, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// 开发时把接口和文件链接的请求转给本地后端，地址与 scripts/dev.mjs 生成的开发配置一致。
const DEV_API_TARGET = process.env['LA_MANAGER_DEV_API'] ?? 'http://127.0.0.1:8080'

// pdf.js 渲染时按需读取的数据文件：中日韩字体等用的 CMap、PDF 没有嵌入的标准字体、图片解码用的 wasm、ICC 色彩配置。
const PDFJS_DATA_DIRECTORIES = ['cmaps', 'standard_fonts', 'wasm', 'iccs']

/** 在 `/assets/pdfjs-<版本>/` 下提供 pdf.js 的数据文件：开发服务器直接读 node_modules，构建时复制进产物。 */
function pdfjsData(): Plugin {
  const packageRoot = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
  const { version } = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
    version: string
  }
  // 路径带版本号，升级 pdf.js 后地址随之改变，后端可以和 assets 下的其他资源一样长期缓存。
  const prefix = `assets/pdfjs-${version}/`
  return {
    name: 'la-manager:pdfjs-data',
    configureServer(server) {
      server.middlewares.use(`/${prefix}`, (request, response, next) => {
        const [pathname = ''] = (request.url ?? '').split('?')
        const [directory = '', file = '', ...rest] = pathname.slice(1).split('/')
        // 只认数据目录下一层的文件名，其余交给 Vite 处理，不会读到数据目录以外的文件。
        if (
          !PDFJS_DATA_DIRECTORIES.includes(directory) ||
          file === '' ||
          rest.length > 0 ||
          file.startsWith('.')
        ) {
          next()
          return
        }
        if (file.endsWith('.wasm')) {
          response.setHeader('content-type', 'application/wasm')
        }
        createReadStream(join(packageRoot, directory, file))
          .on('error', () => next())
          .pipe(response)
      })
    },
    generateBundle() {
      for (const directory of PDFJS_DATA_DIRECTORIES) {
        for (const file of readdirSync(join(packageRoot, directory))) {
          this.emitFile({
            type: 'asset',
            fileName: `${prefix}${directory}/${file}`,
            source: readFileSync(join(packageRoot, directory, file)),
          })
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), pdfjsData()],
  server: {
    // 监听所有网卡，局域网里的手机等设备可以直接打开开发服务器；后端仍只监听本机，经下面的转发访问。
    host: '0.0.0.0',
    // 不用字符串简写：简写会把 Host 头改成后端地址，后端按 Host 拼出的下载链接就指向了后端，而不是开发服务器。
    proxy: { '^/(api|f|dl)/': { target: DEV_API_TARGET } },
  },
})
