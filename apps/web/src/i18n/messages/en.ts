import type { Messages } from '../translate.ts'

/** 英语文案表。 */
export const en: Messages = {
  appName: 'λ-manager',
  serverStatusChecking: 'Connecting to server',
  serverStatusOk: 'Connected to server',
  serverStatusFailed: 'Cannot connect to server',

  cancel: 'Cancel',
  close: 'Close',
  retry: 'Retry',
  errorCode: (code) => `Error code: ${code}`,

  navigation: 'Navigation',
  openNavigation: 'Open navigation',
  roots: 'Roots',
  publicRoot: 'Public',
  trash: 'Trash',
  settings: 'Settings',
  breadcrumbs: 'Location',

  upload: 'Upload',
  newFolder: 'New folder',
  newFile: 'New file',
  download: 'Download',
  downloadArchive: 'Download as zip',
  moreActions: 'More actions',
  searchFileName: 'Search file names',
  viewMode: 'View',
  viewList: 'List',
  viewGrid: 'Grid',
  selectAll: 'Select all',
  selectEntry: (name) => `Select “${name}”`,
  selectedCount: (count) => (count === 1 ? '1 item selected' : `${count} items selected`),
  clearSelection: 'Clear selection',

  columnName: 'Name',
  columnSize: 'Size',
  columnModified: 'Modified',
  symlink: 'Symbolic link',

  open: 'Open',
  rename: 'Rename',
  moveTo: 'Move to',
  copyTo: 'Copy to',
  copyLink: 'Copy link',
  delete: 'Delete',
  linkCopied: 'Link copied',

  folderLoading: 'Loading',
  folderEmpty: 'This folder is empty',
  folderLoadFailed: 'Could not load this folder',

  conflictTitle: (name) => `“${name}” already exists`,
  conflictDescription: 'The destination already has a file or folder with this name.',
  conflictOverwrite: 'Replace',
  conflictSkip: 'Skip',
  conflictRename: 'Keep both',
  conflictApplyToRemaining: (count) =>
    count === 1 ? 'Do this for the other conflict' : `Do this for the other ${count} conflicts`,

  uploadPanelTitle: 'Uploads',
  uploadSummary: (done, total) => `${done} of ${total} files`,
  uploadQueued: 'Waiting',
  uploadDone: 'Done',
  uploadFailed: 'Failed',
  uploadCanceled: 'Canceled',
  cancelUpload: (name) => `Cancel uploading “${name}”`,
  cancelAllUploads: 'Cancel all',

  theme: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
}
