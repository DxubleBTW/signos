import { useEffect, useId, useState, type ReactNode } from 'react'
import { AVATARS, type Settings } from '@shared/settings'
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
        <label className="choice" key={o.value}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span className="text">
            <span>{o.label}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

function WaitTime({ value, save }: { value: number; save: SaveFn }) {
  const [text, setText] = useState(String(value))
  const [problem, setProblem] = useState<string | null>(null)
  const id = useId()
  useEffect(() => setText(String(value)), [value])

  const commit = () => {
    const clean = text.trim()
    if (!/^\d+$/.test(clean) || Number(clean) > 30) {
      setProblem('Use a whole number from 0 to 30.')
      return
    }
    setProblem(null)
    const n = Number(clean)
    if (n !== value) void save({ autoRunSeconds: n })
  }

  return (
    <div className="field">
      <label htmlFor={`${id}-wait`}>Seconds before an ordinary action runs by itself</label>
      <input
        id={`${id}-wait`}
        className="narrow"
        type="number"
        inputMode="numeric"
        min={0}
        max={30}
        step={1}
        value={text}
        aria-describedby={`${id}-hint${problem ? ` ${id}-problem` : ''}`}
        aria-invalid={problem ? true : undefined}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
      />
      {problem && (
        <p id={`${id}-problem`} className="error">
          {problem}
        </p>
      )}
      <p id={`${id}-hint`} className="hint">
        From 0 to 30. Use 0 to always wait for your Yes. You can also stop the timer each time. Risky actions always wait
        for Yes.
      </p>
    </div>
  )
}

export function SettingsPage({ settings, save }: { settings: Settings; save: SaveFn }) {
  const searchId = useId()
  const avatarId = useId()

  return (
    <div className="page-sections">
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
          <Check
            checked={settings.handsFree}
            onChange={(handsFree) => void save({ handsFree })}
            label="Hands-free"
            hint="Sign-Speak notices when you start and stop signing. Turn this off to press Start sentence and End sentence yourself."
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
          <Radios
            legend="Colors"
            value={settings.theme}
            onChange={(theme) => void save({ theme })}
            options={[
              { value: 'system', label: 'Same as Windows' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' }
            ]}
          />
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
