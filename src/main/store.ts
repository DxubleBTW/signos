import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SettingsSchema, defaultSettings, type Settings } from '@shared/settings'

export interface Crypt {
  encrypt(text: string): Buffer
  decrypt(data: Buffer): string
}

function loadSettings(file: string): Settings {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return defaultSettings
  }
  if (typeof raw !== 'object' || raw === null) return defaultSettings
  const good: Record<string, unknown> = {}
  for (const [key, schema] of Object.entries(SettingsSchema.shape)) {
    const parsed = schema.safeParse((raw as Record<string, unknown>)[key])
    if (parsed.success) good[key] = parsed.data
  }
  return SettingsSchema.parse(good)
}

/** Settings as plain JSON. The access code is separate and encrypted for this Windows user. */
export function createStore(dir: string, crypt: Crypt) {
  mkdirSync(dir, { recursive: true })
  const settingsFile = join(dir, 'settings.json')
  const codeFile = join(dir, 'access.bin')
  let settings = loadSettings(settingsFile)
  let code: string | null = null
  try {
    code = crypt.decrypt(readFileSync(codeFile)) || null
  } catch {
    // No code yet, or it was saved by another Windows user.
  }

  function save(file: string, data: string | Buffer): void {
    writeFileSync(`${file}.new`, data)
    renameSync(`${file}.new`, file)
  }

  return {
    settings: () => settings,
    update(patch: unknown): boolean {
      const parsed = SettingsSchema.safeParse({ ...settings, ...(typeof patch === 'object' ? patch : {}) })
      if (!parsed.success) return false
      settings = parsed.data
      save(settingsFile, JSON.stringify(settings, null, 2))
      return true
    },
    code: () => code,
    setCode(next: string | null): void {
      code = next
      if (next) save(codeFile, crypt.encrypt(next))
      else rmSync(codeFile, { force: true })
    }
  }
}
