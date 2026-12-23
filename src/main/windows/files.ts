import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { isSafeToOpen } from '@engine/files'
import type { FoundFile } from './desktop'

const MAX_DEPTH = 5
const MAX_ENTRIES = 20_000
const SKIP = new Set(['node_modules', 'appdata', '$recycle.bin', '__pycache__', 'venv'])

/** Documents, pictures and media in the user's own folders. Looks near the top first. */
export async function findUserFiles(roots: string[]): Promise<FoundFile[]> {
  const found: FoundFile[] = []
  const seen = new Set<string>()
  let level = [...new Set(roots)]
  let entries = 0
  for (let depth = 0; depth <= MAX_DEPTH && level.length; depth++) {
    const next: string[] = []
    for (const folder of level) {
      if (seen.has(folder.toLowerCase())) continue
      seen.add(folder.toLowerCase())
      const items = await readdir(folder, { withFileTypes: true }).catch(() => [])
      for (const item of items) {
        if (++entries > MAX_ENTRIES) return found
        if (item.name.startsWith('.') || item.isSymbolicLink()) continue
        const path = join(folder, item.name)
        if (item.isDirectory()) {
          if (!SKIP.has(item.name.toLowerCase())) next.push(path)
        } else if (item.isFile() && isSafeToOpen(item.name)) found.push({ name: item.name, path })
      }
    }
    level = next
  }
  return found
}
