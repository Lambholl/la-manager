export { errorCodeSchema, errorResponseSchema } from './api/errors.ts'
export type { ErrorCode, ErrorResponse } from './api/errors.ts'
export { HEALTH_PATH, healthResponseSchema } from './api/health.ts'
export type { HealthResponse } from './api/health.ts'
export {
  CSRF_HEADER,
  SESSION_PATH,
  loginRequestSchema,
  sessionResponseSchema,
} from './api/session.ts'
export type { LoginRequest, SessionResponse } from './api/session.ts'
export { canAccessRoot, getRootScope, isOperationAllowed } from './auth/permissions.ts'
export type { Identity, Operation, PermissionSettings, RootScope } from './auth/permissions.ts'
