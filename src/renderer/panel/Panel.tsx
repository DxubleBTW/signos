import { useEffect, useRef, useState } from 'react'
import type { PanelPage, Result } from '@shared/api'
import type { Settings } from '@shared/settings'
import { useAppState, useAppearance, useSettings } from '../common/hooks'
import { Icon, type IconName } from '../common/Icon'
import { HistoryPage } from './HistoryPage'
import { OnboardingPage } from './OnboardingPage'
import { SettingsPage } from './SettingsPage'
import { SignsPage } from './SignsPage'
import { ShortcutsPage } from './ShortcutsPage'

export type SaveFn = (patch: Partial<Settings>) => Promise<Result>

const PAGES: { id: PanelPage; label: string; icon: IconName }[] = [
  { id: 'settings', icon: 'settings', label: 'Settings' },
  { id: 'signs', icon: 'hand', label: 'Teach' },
  { id: 'shortcuts', icon: 'shortcut', label: 'Shortcuts' },
  { id: 'history', icon: 'history', label: 'History' },
  { id: 'onboarding', icon: 'start', label: 'Getting started' }
]

export function pageFromHash(hash: string): PanelPage {
  const m = /^#\/?([a-z]+)/.exec(hash)
  const id = m?.[1]
  return PAGES.some((p) => p.id === id) ? (id as PanelPage) : 'settings'
}

function useHashPage(): PanelPage {
  const [page, setPage] = useState(() => pageFromHash(location.hash))
  useEffect(() => {
    const onHash = () => setPage(pageFromHash(location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return page
}

export function PanelApp() {
  const state = useAppState()
  const settings = useSettings()
  const page = useHashPage()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  const [saveNote, setSaveNote] = useState<Result | null>(null)
  useAppearance(settings)

  const label = PAGES.find((p) => p.id === page)?.label ?? 'Settings'

  useEffect(() => {
    document.title = `${label} - SignOS`
    setSaveNote(null)
    // Move focus to the new page's heading, but not when the window first opens.
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [page, label])

  const save: SaveFn = async (patch) => {
    const result = await window.signos.updateSettings(patch)
    setSaveNote(result.ok ? { ok: true, message: result.message || 'Saved.' } : result)
    return result
  }

  return (
    <div className="panel">
      <header className="panel-header">
        <p className="app-name">SignOS</p>
        <nav aria-label="Pages">
          <ul>
            {PAGES.map((p) => (
              <li key={p.id}>
                <a href={`#/${p.id}`} aria-current={p.id === page ? 'page' : undefined}>
                  <Icon name={p.icon} />
                  {p.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="panel-main" key={page} data-page={page}>
        <h1 ref={headingRef} tabIndex={-1} className={page === 'onboarding' ? 'sr-only' : undefined}>
          {label}
        </h1>
        {!state || !settings ? (
          <p>Loading.</p>
        ) : page === 'settings' ? (
          <SettingsPage settings={settings} hotkeyTaken={state.hotkeyTaken} save={save} />
        ) : page === 'signs' ? (
          <SignsPage settings={settings} />
        ) : page === 'shortcuts' ? (
          <ShortcutsPage settings={settings} save={save} />
        ) : page === 'history' ? (
          <HistoryPage state={state} />
        ) : (
          <OnboardingPage state={state} settings={settings} save={save} />
        )}
      </main>
      <footer className="panel-footer">
        <div role="status">{saveNote && <p className={saveNote.ok ? undefined : 'error'}>{saveNote.message}</p>}</div>
      </footer>
    </div>
  )
}
