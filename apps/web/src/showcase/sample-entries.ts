import type { Entry, RootsResponse } from '@la-manager/shared'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
// 固定的基准时间，截图之间的修改时间不变。
const BASE_MS = Date.UTC(2026, 10, 20, 8, 30)

function file(name: string, size: number, ageMs: number, isSymlink = false): Entry {
  return { name, kind: 'file', isSymlink, size, modifiedAtMs: BASE_MS - ageMs }
}

function folder(name: string, ageMs: number, isSymlink = false): Entry {
  return { name, kind: 'directory', isSymlink, size: 0, modifiedAtMs: BASE_MS - ageMs }
}

/** 组件展示页用的根目录。 */
export const SAMPLE_ROOTS: RootsResponse['roots'] = [
  { name: 'files', isPublic: false },
  { name: 'media', isPublic: true },
  { name: 'backup-2026', isPublic: false },
]

/** 组件展示页用的文件夹条目：各种类型、长名称、中日文名称、符号链接和特殊文件。 */
export const SAMPLE_ENTRIES: readonly Entry[] = [
  folder('文档', 2 * HOUR_MS),
  folder('Photos', 3 * DAY_MS),
  folder('写真と動画', 12 * DAY_MS),
  folder('projects', 40 * DAY_MS),
  folder('一个名字非常非常长的文件夹，用来检查列表和网格里名称的截断方式是否合适', 90 * DAY_MS),
  folder('shared-link', 5 * DAY_MS, true),
  file('README.md', 4_210, 30 * 60 * 1000),
  file('会议记录 2026-11.txt', 18_944, 5 * HOUR_MS),
  file('設計メモ.md', 7_302, 26 * HOUR_MS),
  file('screenshot-desktop-dark.png', 1_843_200, 2 * DAY_MS),
  file('IMG_20261102_143015.jpg', 4_718_592, 25 * DAY_MS),
  file('vacation 2026.mp4', 2_684_354_560, 18 * DAY_MS),
  file('podcast-episode-42.mp3', 58_720_256, 7 * DAY_MS),
  file('debian-13-amd64-netinst.iso', 5_368_709_120, 60 * DAY_MS),
  file('archive.tar.gz', 734_003_200, 33 * DAY_MS),
  file('report-q3.pdf', 2_202_009, 50 * DAY_MS),
  file('budget.csv', 96_512, 9 * DAY_MS),
  file('main.ts', 3_118, 4 * HOUR_MS),
  file('config.toml', 812, 15 * DAY_MS),
  file('empty.txt', 0, 100 * DAY_MS),
  file('.hidden-settings', 256, 200 * DAY_MS),
  file('latest.log', 12_582_912, 10 * 60 * 1000, true),
  { name: 'pipe', kind: 'other', isSymlink: false, size: 0, modifiedAtMs: BASE_MS - 3 * DAY_MS },
]

/** 组件展示页用的面包屑路径。 */
export const SAMPLE_SEGMENTS: readonly string[] = ['projects', 'la-manager', '设计稿']
