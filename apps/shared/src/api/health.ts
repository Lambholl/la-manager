import { z } from 'zod'

/** 健康检查接口的路径。 */
export const HEALTH_PATH = '/api/health'

/** 健康检查接口响应的 schema。 */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
})

/** 健康检查接口的响应。 */
export type HealthResponse = z.infer<typeof healthResponseSchema>
