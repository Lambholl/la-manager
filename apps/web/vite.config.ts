import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 开发时把接口和文件链接的请求转给本地后端，地址与 scripts/dev.mjs 生成的开发配置一致。
const DEV_API_TARGET = process.env['LA_MANAGER_DEV_API'] ?? 'http://127.0.0.1:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    // 不用字符串简写：简写会把 Host 头改成后端地址，后端按 Host 拼出的下载链接就指向了后端，而不是开发服务器。
    proxy: { '^/(api|f|dl)/': { target: DEV_API_TARGET } },
  },
})
