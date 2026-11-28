const DIGIT_ZERO = 0x30
const DIGIT_NINE = 0x39

function isDigit(code: number): boolean {
  return code >= DIGIT_ZERO && code <= DIGIT_NINE
}

function findDigitRunEnd(text: string, start: number): number {
  let end = start
  while (end < text.length && isDigit(text.charCodeAt(end))) {
    end += 1
  }
  return end
}

function skipLeadingZeros(text: string, start: number, end: number): number {
  let index = start
  // 留下最后一位：全是 0 的数字串按 0 比较。
  while (index < end - 1 && text.charCodeAt(index) === DIGIT_ZERO) {
    index += 1
  }
  return index
}

/**
 * 比较两个文件名，按升序排在前面的返回负数。
 * 连续的 ASCII 数字按数值比较，字母不区分大小写，其余字符按 UTF-16 码元比较。
 * 按这些规则相同（如只差大小写或前导零）时，再按原文的码元比较。结果不随界面语言和浏览器区域变化。
 */
export function compareNames(a: string, b: string): number {
  // toLowerCase 用 Unicode 的默认大小写映射，不受区域设置影响。
  const left = a.toLowerCase()
  const right = b.toLowerCase()
  let i = 0
  let j = 0
  while (i < left.length && j < right.length) {
    const leftCode = left.charCodeAt(i)
    const rightCode = right.charCodeAt(j)
    if (isDigit(leftCode) && isDigit(rightCode)) {
      const leftEnd = findDigitRunEnd(left, i)
      const rightEnd = findDigitRunEnd(right, j)
      const leftStart = skipLeadingZeros(left, i, leftEnd)
      const rightStart = skipLeadingZeros(right, j, rightEnd)
      // 去掉前导零后，位数多的数值大；位数相同时逐位比较即可。
      const lengthDifference = leftEnd - leftStart - (rightEnd - rightStart)
      if (lengthDifference !== 0) {
        return lengthDifference
      }
      for (let k = 0; k < leftEnd - leftStart; k += 1) {
        const digitDifference = left.charCodeAt(leftStart + k) - right.charCodeAt(rightStart + k)
        if (digitDifference !== 0) {
          return digitDifference
        }
      }
      i = leftEnd
      j = rightEnd
    } else if (leftCode !== rightCode) {
      return leftCode - rightCode
    } else {
      i += 1
      j += 1
    }
  }
  const remainderDifference = left.length - i - (right.length - j)
  if (remainderDifference !== 0) {
    return remainderDifference
  }
  return a < b ? -1 : a > b ? 1 : 0
}
