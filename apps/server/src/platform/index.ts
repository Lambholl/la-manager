import { linuxPlatform } from './linux.ts'
import type { Platform } from './platform.ts'
import { win32Platform } from './win32.ts'

export type { Platform } from './platform.ts'

/** 当前操作系统的取值；Windows 以外的系统都按 Linux 处理。 */
export const platform: Platform = process.platform === 'win32' ? win32Platform : linuxPlatform
