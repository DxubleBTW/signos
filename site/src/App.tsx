import { Button } from '@astryxdesign/core/Button'
import { Switch } from '@astryxdesign/core/Switch'
import { useRef, useState } from 'react'
import { Icon } from './Icon'
import { DOWNLOAD_URL } from './links'
import { setMotion, useMotion } from './motion'
import { Commands, Demo, End, Install, Mistakes, Privacy } from './sections/Rest'
import { Story } from './sections/Story'
import { Why } from './sections/Why'
import { Try, type Asked } from './sections/Try'

const LINKS = [
  ['#try', 'Try it'],
  ['#commands', 'Commands'],
  ['#privacy', 'Privacy'],
  ['#install', 'Install']
] as const

export function App() {
  const motion = useMotion()
  const section = useRef<HTMLElement>(null)
  const [asked, setAsked] = useState<Asked | null>(null)
  const toTry = () => section.current?.scrollIntoView({ behavior: motion ? 'smooth' : 'auto' })
  const sign = (sentence: string) => {
    setAsked((a) => ({ sentence, times: (a?.times ?? 0) + 1 }))
    toTry()
  }
  // The built theme is plain CSS (src/theme/signos.css). These marks switch it on without Astryx's 97 KB theme code.
  return (
    <div data-astryx-theme="signos" data-theme="light">
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="header">
        <a className="logo" href="#top" translate="no">
          <span className="logo-tile">
            <Icon name="hand-waving" size={20} />
          </span>
          SignOS
        </a>
        <nav aria-label="Page">
          {LINKS.map(([href, text]) => (
            <a key={href} href={href}>
              {text}
            </a>
          ))}
        </nav>
        <Switch label="Motion" value={motion} onChange={setMotion} labelPosition="start" />
        <span className="header-get">
          <Button variant="primary" size="sm" label="Download" href={DOWNLOAD_URL} />
        </span>
      </header>
      <main id="main" tabIndex={-1}>
        <Story onTry={toTry} />
        <Why />
        <Try asked={asked} section={section} />
        <Commands onSign={sign} />
        <Mistakes />
        <Privacy />
        <Demo />
        <Install />
        <End />
      </main>
      <footer className="wrap footer">
        <nav aria-label="Page, again">
          {LINKS.map(([href, text]) => (
            <a key={href} href={href}>
              {text}
            </a>
          ))}
        </nav>
        <p>SignOS is an entry for the Sign-Speak IRIS 5 Hackathon. Sign-Speak reads the signs and draws the avatar. Claude helps with sentences the built-in rules do not know.</p>
        <p>This page uses no trackers and loads nothing from other sites.</p>
      </footer>
    </div>
  )
}
