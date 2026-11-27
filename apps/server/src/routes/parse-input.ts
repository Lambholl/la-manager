import type { z } from 'zod'
import { HttpError } from '../http-error.ts'

/**
 * 用 schema 校验路由参数、查询参数或请求体。
 *
 * @throws HttpError 400 INVALID_REQUEST：不符合 schema。
 */
export function parseInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(input)
  if (!result.success) {
    throw new HttpError(400, 'INVALID_REQUEST')
  }
  return result.data
}
