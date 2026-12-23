import type { KeyCommand } from '@shared/actions'

export interface OpenWindow {
  id: bigint
  title: string
  /** Program name without the ending, for example "chrome". */
  program: string
}
export interface InstalledApp {
  name: string
  /** Windows AppUserModelID. Only ever read from the Start menu list. */
  id: string
}
export interface FoundFile {
  name: string
  path: string
}

/** Everything SignOS can do to Windows. There is no way to run a command line through it. */
export interface Desktop {
  /** Front to back, without SignOS's own windows. */
  windows(): OpenWindow[]
  isOpen(id: bigint): boolean
  /** False if Windows blocks input into this window because it runs as administrator. */
  canControl(id: bigint): boolean
  /** True only if the window really is in front afterwards. */
  focus(id: bigint): Promise<boolean>
  /** Asks the window to close, the same as its X button. */
  close(id: bigint): void
  /** Types into `id` and stops if another window comes to the front. Returns how many characters went in. */
  type(id: bigint, text: string): Promise<number>
  press(key: KeyCommand | 'undo'): Promise<void>
  volume(): { level: number; muted: boolean }
  setVolume(level: number): void
  setMuted(muted: boolean): void
  apps(options?: { refresh?: boolean }): Promise<InstalledApp[]>
  launch(app: InstalledApp): void
  files(): Promise<FoundFile[]>
  openFile(path: string): Promise<boolean>
  openUrl(url: string): Promise<void>
}
