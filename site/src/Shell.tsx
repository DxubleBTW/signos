import { Switch } from '@astryxdesign/core/Switch'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { DEMO_VIDEO_URL, DOWNLOAD_URL } from './links'
import { setMotion, useMotion } from './motion'

/** What every page has: the header with its tabs, and the footer. */

export type Page = 'home' | 'details' | 'live'

export function Shell({ page, children }: { page: Page; children: ReactNode }) {
  const motion = useMotion()
  // The built theme is plain CSS (src/theme/signos.css). These marks switch it on without Astryx's 97 KB theme code.
  return (
    <div data-astryx-theme="signos" data-theme="light" className={`page page-${page}`}>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="header">
        <a className="logo" href={page === 'home' ? '#top' : '/'} translate="no" aria-label="SignOS, first screen">
          <span className="logo-tile">
            <Icon name="hand-waving" size={20} />
          </span>
          <span className="logo-name">SignOS</span>
        </a>
        <div className="header-side">
        <nav aria-label="Pages">
          <a className="tab-try" href={page === 'home' ? '#drive' : '/#drive'}>
            Try it
          </a>
          <a href="/details" aria-current={page === 'details' ? 'page' : undefined}>
            Details
          </a>
          <a href="/live" aria-current={page === 'live' ? 'page' : undefined}>
            Live test
          </a>
        </nav>
        <span className="header-motion">
          <Switch label="Motion" value={motion} onChange={setMotion} labelPosition="start" />
        </span>
        <a className="header-get" href={DOWNLOAD_URL}>
          Download
        </a>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="footer">
        <p>SignOS, a hackathon project. No Deaf person or signer has tested it yet.</p>
        <nav aria-label="More">
          <a href="/details#privacy">Privacy</a>
          <a href="/details#results">Test results</a>
          {DEMO_VIDEO_URL && <a href={DEMO_VIDEO_URL}>Demo video</a>}
        </nav>
      </footer>
    </div>
  )
}
