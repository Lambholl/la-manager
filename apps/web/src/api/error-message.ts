import type { ErrorCode } from '@la-manager/shared'
import type { MessageKey, Translate } from '../i18n/translate.ts'
import { ApiError } from './api-client.ts'

type RetryErrorCode = 'RATE_LIMITED' | 'LOGIN_RATE_LIMITED'

// 带等待秒数的两个错误码单独处理，其余错误码都要有文案：新增错误码时类型检查会提示补上。
const ERROR_MESSAGE_KEYS: Readonly<Record<Exclude<ErrorCode, RetryErrorCode>, MessageKey>> = {
  INVALID_REQUEST: 'errorInvalidRequest',
  INVALID_NAME: 'errorInvalidName',
  UNAUTHORIZED: 'errorUnauthorized',
  CSRF_REJECTED: 'errorCsrfRejected',
  NOT_FOUND: 'errorNotFound',
  NOT_A_DIRECTORY: 'errorNotADirectory',
  NOT_A_FILE: 'errorNotAFile',
  PATH_EXCLUDED: 'errorPathExcluded',
  ALREADY_EXISTS: 'errorAlreadyExists',
  CROSS_DEVICE: 'errorCrossDevice',
  TARGET_INSIDE_SOURCE: 'errorTargetInsideSource',
  SOURCE_INSIDE_TARGET: 'errorSourceInsideTarget',
  CONTAINS_EXCLUDED: 'errorContainsExcluded',
  PERMISSION_DENIED: 'errorPermissionDenied',
  ENTRY_BUSY: 'errorEntryBusy',
  SYMLINK_NOT_PERMITTED: 'errorSymlinkNotPermitted',
  FILE_TOO_LARGE: 'errorFileTooLarge',
  NOT_TEXT: 'errorNotText',
  FILE_MODIFIED: 'errorFileModified',
  UPLOAD_OFFSET_MISMATCH: 'errorUploadOffsetMismatch',
  UPLOAD_BUSY: 'errorUploadBusy',
  RANGE_NOT_SATISFIABLE: 'errorRangeNotSatisfiable',
  INVALID_DOWNLOAD_LINK: 'errorInvalidDownloadLink',
  INVALID_CREDENTIALS: 'errorInvalidCredentials',
  PASSWORD_NOT_SET: 'errorPasswordNotSet',
  INTERNAL_ERROR: 'errorInternal',
}

/** 把请求失败的原因翻译成当前界面语言的一句话。 */
export function getErrorMessage(t: Translate, error: unknown): string {
  if (!(error instanceof ApiError)) {
    return t('errorUnexpected')
  }
  if (error.status === null) {
    return t('errorNetwork')
  }
  const seconds = error.retryAfterSeconds ?? null
  switch (error.code) {
    case null:
      return t('errorHttpStatus', error.status)
    case 'RATE_LIMITED':
      return t('errorRateLimited', seconds)
    case 'LOGIN_RATE_LIMITED':
      return t('errorLoginRateLimited', seconds)
    default:
      return t(ERROR_MESSAGE_KEYS[error.code])
  }
}
