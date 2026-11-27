import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import { HEALTH_PATH } from '@la-manager/shared'
import type { HealthResponse } from '@la-manager/shared'
import type { Config } from './config/schema.ts'

/** 按配置创建 Fastify 实例并注册路由；监听和关闭由调用方负责。 */
export function createApp(config: Config): FastifyInstance {
  const app = Fastify({
    logger: true,
    trustProxy: config.server.trustedProxies,
  })
  app.get(HEALTH_PATH, (): HealthResponse => ({ status: 'ok' }))
  return app
}
