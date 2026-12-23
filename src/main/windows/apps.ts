import { execFile } from 'node:child_process'
import { join } from 'node:path'
import type { InstalledApp } from './desktop'

const WINDOWS = process.env.SystemRoot ?? 'C:\\Windows'
const POWERSHELL = join(WINDOWS, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
/** Fixed text. Nothing the user signs is ever added to it. */
const LIST_APPS = '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress'
/** Start menu entries that are not apps. */
const NOT_APPS = /uninstall|\breadme\b|release notes|\bhelp\b|documentation|\bmanual\b|website/i

export function readApps(json: string): InstalledApp[] {
  const raw: unknown = JSON.parse(json.replace(/^\ufeff/, '') || '[]')
  const byName = new Map<string, InstalledApp>()
  for (const entry of Array.isArray(raw) ? raw : [raw]) {
    const { Name: name, AppID: id } = (entry ?? {}) as { Name?: unknown; AppID?: unknown }
    if (typeof name !== 'string' || typeof id !== 'string' || !name.trim() || !id) continue
    if (NOT_APPS.test(name) || /^[a-z][a-z0-9+.-]+:\/\//i.test(id) || /["\r\n]/.test(id)) continue
    if (/\.(?:url|html?|txt|chm|pdf|md|rtf|bat|cmd|ps1|vbs|js)$/i.test(id)) continue
    const key = name.trim().toLowerCase()
    if (!byName.has(key)) byName.set(key, { name: name.trim(), id })
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function listInstalledApps(): Promise<InstalledApp[]> {
  return new Promise((resolve, reject) => {
    execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Restricted', '-Command', LIST_APPS],
      { windowsHide: true, timeout: 20_000, maxBuffer: 4 * 1024 * 1024 },
      (error, out) => {
        try {
          if (error) throw error
          resolve(readApps(out))
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)))
        }
      }
    )
  })
}

/** Starts a Start menu app by its ID, without a shell. */
export function launchApp(app: InstalledApp): void {
  // Explorer hands over to the running shell and then reports exit code 1, so its result says nothing.
  execFile(join(WINDOWS, 'explorer.exe'), [`shell:AppsFolder\\${app.id}`], () => undefined)
}
