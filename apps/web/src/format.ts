const SIZE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'] as const
const SIZE_STEP = 1024

/**
 * 按二进制单位显示文件大小，如 `1.5 MiB`。
 *
 * @param bytes 非负整数。
 */
export function formatSize(bytes: number): string {
  let value = bytes
  let unitIndex = 0
  while (value >= SIZE_STEP && unitIndex < SIZE_UNITS.length - 1) {
    value /= SIZE_STEP
    unitIndex += 1
  }
  const unit = SIZE_UNITS[unitIndex] ?? 'B'
  if (unitIndex === 0) {
    return `${value} ${unit}`
  }
  // 小于 10 的值留一位小数，更大的值取整，显示宽度保持在四位数字以内。
  return `${value < 10 ? value.toFixed(1) : Math.round(value).toString()} ${unit}`
}

function pad(value: number): string {
  return value.toString().padStart(2, '0')
}

/** 按 `yy-MM-dd HH:mm` 显示浏览器所在时区的时间，不随界面语言变化。 */
export function formatDateTime(timeMs: number): string {
  const date = new Date(timeMs)
  return `${pad(date.getFullYear() % 100)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
