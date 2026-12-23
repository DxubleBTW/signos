/** Only documents, pictures, sound and video. Everything else, including anything that can run code, is refused. */
const SAFE_ENDINGS = new Set([
  'pdf', 'txt', 'md', 'rtf', 'csv', 'doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp', 'pages', 'epub',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'tif', 'tiff', 'mp3', 'wav', 'm4a', 'flac', 'mp4', 'mov', 'mkv', 'webm', 'avi', 'srt', 'vtt'
])

export function fileEnding(name: string): string | null {
  return /\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase() ?? null
}

export function isSafeToOpen(fileName: string): boolean {
  if (/[:"<>|?*\u0000-\u001f]/.test(fileName)) return false
  const ending = fileEnding(fileName)
  return ending !== null && SAFE_ENDINGS.has(ending)
}
