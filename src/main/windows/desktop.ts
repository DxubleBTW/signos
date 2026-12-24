import type { Folder, KeyCommand, SettingsPage } from '@shared/actions'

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

/** A button, link, tab or box in a window. */
export interface Control {
  name: string
  /** What Windows calls it. It is only good while the window stays as it is. */
  id: string
}

/** Everything SignOS can do to Windows. There is no way to run a command line through it. */
export interface Desktop {
  /** Front to back, without SignOS's own windows. */
  windows(): OpenWindow[]
  isOpen(id: bigint): boolean
  /** False if Windows blocks input into this window because it runs as administrator. */
  canControl(id: bigint): boolean
  /** Waits for held Ctrl, Alt, Shift and Windows keys. False if one stays down. */
  keysUp(signal: AbortSignal): Promise<boolean>
  /** True only if the window really is in front afterwards. */
  focus(id: bigint, signal: AbortSignal): Promise<boolean>
  /** Asks the window to close, the same as its X button. */
  close(id: bigint): void
  /** Types into `id` and stops at `signal` or if another window comes to the front. Returns how many characters went in. */
  type(id: bigint, text: string, signal: AbortSignal): Promise<number>
  /** Presses the key only if `id` is in front. Null is for keys that go to Windows itself. False if it was not pressed. */
  press(key: KeyCommand | 'undo', id: bigint | null, signal: AbortSignal): Promise<boolean>
  volume(): { level: number; muted: boolean }
  setVolume(level: number): void
  setMuted(muted: boolean): void
  apps(options?: { refresh?: boolean }): Promise<InstalledApp[]>
  launch(app: InstalledApp): void
  files(): Promise<FoundFile[]>
  openFile(path: string): Promise<boolean>
  openUrl(url: string): Promise<void>
  openSettings(page: SettingsPage): Promise<void>
  openFolder(folder: Folder): Promise<boolean>
  /** What can be pressed in the window and is on the screen. */
  controls(id: bigint): Promise<Control[]>
  /** False if it is gone or has another name by now. */
  pressControl(id: bigint, control: Control): Promise<boolean>
}
