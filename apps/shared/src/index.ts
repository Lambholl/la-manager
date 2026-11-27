export { errorCodeSchema, errorResponseSchema } from './api/errors.ts'
export type { ErrorCode, ErrorResponse } from './api/errors.ts'
export {
  ENTRIES_ROUTE,
  ROOTS_PATH,
  SEARCH_ROUTE,
  entriesQuerySchema,
  entriesResponseSchema,
  entrySchema,
  getEntriesPath,
  getSearchPath,
  rootParamsSchema,
  rootsResponseSchema,
  searchQuerySchema,
  searchResponseSchema,
  searchResultSchema,
} from './api/files.ts'
export type { EntriesResponse, Entry, RootsResponse, SearchResponse } from './api/files.ts'
export {
  COPY_PATH,
  MOVE_PATH,
  RENAME_ROUTE,
  createEntryRequestSchema,
  entryResponseSchema,
  getRenamePath,
  moveCopyRequestSchema,
  moveCopyResponseSchema,
  renameRequestSchema,
} from './api/file-operations.ts'
export type {
  CreateEntryRequest,
  EntryResponse,
  MoveCopyRequest,
  MoveCopyResponse,
  RenameRequest,
} from './api/file-operations.ts'
export { HEALTH_PATH, healthResponseSchema } from './api/health.ts'
export type { HealthResponse } from './api/health.ts'
export {
  CSRF_HEADER,
  SESSION_PATH,
  loginRequestSchema,
  sessionResponseSchema,
} from './api/session.ts'
export type { LoginRequest, SessionResponse } from './api/session.ts'
export {
  TEXT_ROUTE,
  getTextPath,
  saveTextRequestSchema,
  saveTextResponseSchema,
  textQuerySchema,
  textResponseSchema,
} from './api/text.ts'
export type { SaveTextRequest, SaveTextResponse, TextResponse } from './api/text.ts'
export { canAccessRoot, getRootScope, isOperationAllowed } from './auth/permissions.ts'
export type { Identity, Operation, PermissionSettings, RootScope } from './auth/permissions.ts'
