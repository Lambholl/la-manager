import { DEFAULT_CONFIG_PATH, ConfigError, loadConfig } from './config/load-config.ts'
import { createApp } from './app.ts'

const configPath = process.env['LA_MANAGER_CONFIG'] ?? DEFAULT_CONFIG_PATH

let config
try {
  config = await loadConfig(configPath)
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message)
    process.exit(1)
  }
  throw error
}

const app = createApp(config)
const { listen } = config.server
await app.listen(
  listen.kind === 'socket' ? { path: listen.path } : { host: listen.host, port: listen.port },
)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.close().then(
      () => process.exit(0),
      (error: unknown) => {
        app.log.error(error)
        process.exit(1)
      },
    )
  })
}
