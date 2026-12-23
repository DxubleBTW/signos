import type { Action } from '@shared/actions'
import type { Shortcut } from '@shared/settings'
import { plain } from './text'

export function matchShortcut(sentence: string, shortcuts: Shortcut[]): Action | null {
  const words = plain(sentence)
  if (!words) return null
  return shortcuts.find((s) => plain(s.phrase) === words)?.action ?? null
}
