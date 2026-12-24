import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react'
import { LOOKS, type LookId } from '@shared/looks'
import { AVATARS, type Settings } from '@shared/settings'
import { FillButton } from '../common/FillButton'
import { lookVars } from '../lib/look'
import { AccessCode } from './AccessCode'
import { CameraPicker } from './Camera'
import { HotkeyRecorder } from './HotkeyRecorder'
import { TestClips } from './TestClips'
import type { SaveFn } from './Panel'

const AVATAR_NAMES: Record<(typeof AVATARS)[number], string> = {
  'default-female': 'Woman',
  'default-male': 'Man',
  'v2-subject-3': 'Person 3 (newer avatar)'
}

function Check({
  checked,
  onChange,
  label,
  hint
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: ReactNode
}) {
  const id = useId()
  return (
    <label className="choice" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="text">
        <span>{label}</span>
        {hint && <span className="hint">{hint}</span>}
      </span>
    </label>
  )
}

function Radios<T extends string>({
  legend,
  value,
  options,
  onChange
}: {
  legend: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const name = useId()
  return (
    <fieldset>
      <legend>{legend}</legend>
      {options.map((o) => (
        <label className={`choice choice-${o.value}`} key={o.value}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span className="text">
            <span>{o.label}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

const PICTURES = LOOKS.map((look) => ({ id: look.id, name: look.name, vars: lookVars(look) as CSSProperties }))

/** Pick a color theme from small pictures of it: a bar with its Yes button. The whole app changes at once. */
function Looks({ value, onChange }: { value: LookId; onChange: (id: LookId) => void }) {
  return (
    <fieldset>
      <legend>Colors</legend>
      <div className="looks">
        {PICTURES.map((p) => (
          <label key={p.id} className="look">
            <input type="radio" name="look" value={p.id} checked={value === p.id} onChange={() => onChange(p.id)} />
            <span className="look-window" style={p.vars} aria-hidden="true">
              <span>
                <b>Aa</b>
                <i />
              </span>
            </span>
            <span className="look-name">{p.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Move the slider, and the Yes button below shows how long that is. */
function WaitTime({ value, save }: { value: number; save: SaveFn }) {
  const [seconds, setSeconds] = useState(value)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const id = useId()
  useEffect(() => setSeconds(value), [value])

  // Save and show the timer once the slider rests.
  useEffect(() => {
    if (seconds === value) return
    const t = setTimeout(() => {
      void save({ autoRunSeconds: seconds })
      setEndsAt(seconds ? Date.now() + seconds * 1000 : null)
    }, 300)
    return () => clearTimeout(t)
  }, [seconds])

  const words = seconds === 0 ? 'Always wait for my Yes' : seconds === 1 ? '1 second' : `${seconds} seconds`
  return (
    <div className="field wait-time">
      <label htmlFor={`${id}-wait`}>Wait before an ordinary action runs by itself</label>
      <div className="slider">
        <input id={`${id}-wait`} type="range" min={0} max={30} value={seconds} aria-valuetext={words} aria-describedby={`${id}-hint`} onChange={(e) => setSeconds(Number(e.target.value))} />
        <output htmlFor={`${id}-wait`}>{words}</output>
      </div>
      <FillButton
        kind="yes"
        icon="check"
        label="Yes, show me"
        held={0}
        timer={endsAt === null ? null : { endsAt, seconds }}
        onClick={() => setEndsAt(seconds ? Date.now() + seconds * 1000 : null)}
      />
      <p id={`${id}-hint`} className="hint">
        Press Yes to see how long that is. Risky actions never run by themselves.
      </p>
    </div>
  )
}

export function SettingsPage({ settings, hotkeyTaken, save }: { settings: Settings; hotkeyTaken: boolean; save: SaveFn }) {
  const searchId = useId()
  const avatarId = useId()

  return (
    <div className="page-sections settings">
      <section aria-labelledby="s-access">
        <h2 id="s-access">Access code</h2>
        <AccessCode />
      </section>

      <section aria-labelledby="s-signing">
        <h2 id="s-signing">Signing</h2>
        <div className="stack">
          <HotkeyRecorder
            value={settings.hotkey}
            onChange={(hotkey) => save({ hotkey })}
          />
          {hotkeyTaken && <p className="error">Another app already uses these keys, so they do not start SignOS. Pick other keys.</p>}
          <Check
            checked={settings.handsFree}
            onChange={(handsFree) => void save({ handsFree })}
            label="Hands-free"
            hint="SignOS sees when you start and stop signing. Turn this off to press Start sentence and End sentence yourself."
          />
          <WaitTime value={settings.autoRunSeconds} save={save} />
        </div>
      </section>

      <section aria-labelledby="s-camera">
        <h2 id="s-camera">Camera</h2>
        <CameraPicker value={settings.cameraId} onChange={(cameraId) => void save({ cameraId })} />
      </section>

      <section aria-labelledby="s-avatar">
        <h2 id="s-avatar">Signing avatar</h2>
        <div className="stack">
          <Check
            checked={settings.avatarOn}
            onChange={(avatarOn) => void save({ avatarOn })}
            label="Show the signing avatar"
            hint="The avatar signs questions and results back to you."
          />
          <div className="field">
            <label htmlFor={avatarId}>Avatar</label>
            <select
              id={avatarId}
              className="narrow"
              value={settings.avatarId}
              disabled={!settings.avatarOn}
              onChange={(e) => void save({ avatarId: e.target.value as Settings['avatarId'] })}
            >
              {AVATARS.map((a) => (
                <option key={a} value={a}>
                  {AVATAR_NAMES[a]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section aria-labelledby="s-help">
        <h2 id="s-help">Other services</h2>
        <div className="stack">
          <p>Your camera video always goes to Sign-Speak, which reads the signs.</p>
          <Check
            checked={settings.useClaude}
            onChange={(useClaude) => void save({ useClaude })}
            label="Ask Claude when the rules do not know a sentence"
            hint="SignOS sends the words, not the video, to Claude by Anthropic. Anything Claude works out always waits for your Yes."
          />
          <Check
            checked={settings.sendFeedback}
            onChange={(sendFeedback) => void save({ sendFeedback })}
            label="Let me send corrections to Sign-Speak"
            hint="After you change the words, SignOS offers to send your correction. It never sends one by itself."
          />
          <Check
            checked={settings.learnSigns}
            onChange={(learnSigns) => void save({ learnSigns })}
            label="Learn how I sign when I say Yes"
            hint={<>SignOS keeps how your hands moved, as points and not as video, on this PC only. You can delete it on the <a href="#/signs">Teach page</a>.</>}
          />
        </div>
      </section>

      <section aria-labelledby="s-search">
        <h2 id="s-search">Web search</h2>
        <div className="field">
          <label htmlFor={searchId}>Search with</label>
          <select
            id={searchId}
            className="narrow"
            value={settings.searchEngine}
            onChange={(e) => void save({ searchEngine: e.target.value as Settings['searchEngine'] })}
          >
            <option value="google">Google</option>
            <option value="bing">Bing</option>
            <option value="duckduckgo">DuckDuckGo</option>
          </select>
        </div>
      </section>

      <section aria-labelledby="s-look">
        <h2 id="s-look">How it looks</h2>
        <div className="stack">
          <Radios
            legend="Text size"
            value={settings.textSize}
            onChange={(textSize) => void save({ textSize })}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'large', label: 'Large' },
              { value: 'largest', label: 'Largest' }
            ]}
          />
          <Check
            checked={settings.bigPicture}
            onChange={(bigPicture) => void save({ bigPicture })}
            label="Large camera picture"
            hint="Shows a large picture above the bar, so you can check that your hands stay in it."
          />
          <Looks value={settings.theme} onChange={(theme) => void save({ theme })} />
        </div>
      </section>

      <section aria-labelledby="s-windows">
        <h2 id="s-windows">Windows</h2>
        <Check
          checked={settings.startWithWindows}
          onChange={(startWithWindows) => void save({ startWithWindows })}
          label="Start SignOS when Windows starts"
        />
      </section>

      <section aria-labelledby="s-clips">
        <h2 id="s-clips">Test with a video</h2>
        <TestClips />
      </section>
    </div>
  )
}
