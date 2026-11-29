import type { Platform } from './platform.ts'

/** Linux 的取值，对应 deb 包的安装布局。 */
export const linuxPlatform: Platform = {
  defaultConfigPath: '/etc/la-manager/config.toml',
  defaultWebDirectory: '/usr/lib/la-manager/web',
  shutdownSignals: ['SIGINT', 'SIGTERM'],
  canListenOnUnixSocket: true,
  // systemd 下没有终端；在终端里运行时报错本来就留在屏幕上。
  shouldPauseOnStartupError: false,
  hasNoFollowFlag: true,
  hasShortNameAliases: false,
  isEntryNameAllowed: () => true,
  areNamesEqual: (first, second) => first === second,
}
