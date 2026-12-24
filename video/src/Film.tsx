import thumb from '@phosphor-icons/core/bold/thumbs-up-bold.svg?raw'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { AbsoluteFill, continueRender, delayRender, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Bar } from './app/Bar'
import { barAt } from './bar'
import { Desktop } from './Desktop'
import { direct } from './direct'
import { arrive, go } from './ease'
import './film.css'
import { World } from './stage/World'
import { Sound } from './Sound'
import { captions, times, type Heard, type Times } from './time'

export interface FilmProps extends Record<string, unknown> {
  /** Seconds of each recorded line, or null. Root.tsx fills this in from public/voice. */
  spoken: (number | null)[]
  voices: (string | null)[]
  /** When every word is said, from voice/words.py. */
  heard: Heard[]
  /** public/recording.mp4, when it is there. */
  recording: string | null
  address: string
}

/** Words that rise into place and leave the same way. */
function Line({ x, y, size, from, to, now, weight = 620, color = 'var(--ink)', children }: { x: number; y: number; size: number; from: number; to: number; now: number; weight?: number; color?: string; children: ReactNode }) {
  if (now < from || now > to + 0.4) return null
  const up = (1 - arrive(now, from, 0.6)) * 115 - go(now, to, 0.4) * 118
  const style: CSSProperties = { left: x, top: y, fontSize: size, fontWeight: weight, color, letterSpacing: size > 80 ? '-0.025em' : undefined, lineHeight: 1.1 }
  return (
    <div className="word-line" style={style}>
      <span style={{ transform: `translateY(${up}%)` }}>{children}</span>
    </div>
  )
}
function Tag({ x, y, from, to, now, children }: { x: number; y: number; from: number; to: number; now: number; children: ReactNode }) {
  if (now < from || now > to) return null
  const t = arrive(now, from, 0.35)
  return (
    <div className="tag" style={{ left: x, top: y, opacity: t * (1 - go(now, to - 0.2, 0.2)), transform: `translateY(${(1 - t) * 18}px)` }}>
      {children}
    </div>
  )
}

const ACTIONS = ['Open any app', 'Open any website', 'Search the web', 'Click any button', 'Open your files', 'Type for you', 'Switch windows', 'Draft an email', 'Play and pause', 'Open settings', 'Turn on captions', 'Zoom and scroll']

function Text({ t, now, address }: { t: Times; now: number; address: string }) {
  const [p, at] = [t.parts, t.at]
  const alone = at(7, '25 right')
  const both = at(7, '48')
  const once = at(7, 'show it once')
  const n = (from: number, a: number, b: number) => Math.round(a + (b - a) * go(now, from, 0.65))
  const right = now < both - 0.3 ? n(alone - 0.5, 0, 25) : now < once + 0.2 ? n(both - 0.3, 25, 48) : 49
  const end = p[7]!.end - 0.3
  const list = at(9, 'only picks')
  return (
    <>
      <Line now={now} x={130} y={118} size={190} weight={620} from={at(1, '22 of 23') - 0.1} to={p[1]!.end - 0.3}>22 of 23</Line>
      <Line now={now} x={138} y={340} size={62} weight={520} from={at(1, 'deaf people')} to={p[1]!.end - 0.3}>deaf people would want to use ASL</Line>
      <Line now={now} x={138} y={418} size={62} weight={520} from={at(1, 'with a home')} to={p[1]!.end - 0.3}>with a home assistant</Line>
      <Line now={now} x={138} y={882} size={34} weight={450} color="var(--ink-soft)" from={at(1, 'In a 2024') + 0.1} to={p[1]!.end - 0.3}>Study at Gallaudet University, CHI 2024</Line>

      <Line now={now} x={120} y={330} size={230} weight={620} from={at(2, 'SignOS') - 0.05} to={p[2]!.end - 0.6}>SignOS</Line>

      <Tag now={now} x={300} y={640} from={at(6, 'SignOS also') + 0.1} to={at(6, 'It knows') - 0.9}>This clip</Tag>
      <Tag now={now} x={1130} y={640} from={at(6, 'SignOS also') + 0.4} to={at(6, 'It knows') - 0.9}>A movement SignOS knows</Tag>

      <Tag now={now} x={1500} y={786} from={at(4, 'Hold') - 0.1} to={at(4, 'it closes')}>
        <span dangerouslySetInnerHTML={{ __html: thumb }} />
        Thumb up
      </Tag>

      <Tag now={now} x={90} y={64} from={p[8]!.start + 0.5} to={p[8]!.end - 0.4}>Screen recording, one take</Tag>

      <Line now={now} x={130} y={210} size={300} weight={620} from={p[7]!.start + 0.25} to={alone - 0.7}>54</Line>
      <Line now={now} x={140} y={540} size={62} weight={520} from={p[7]!.start + 0.35} to={alone - 0.7}>test commands</Line>
      <Line now={now} x={130} y={210} size={300} weight={620} from={alone - 0.6} to={end}>{right}</Line>
      <Line now={now} x={140} y={540} size={62} weight={520} from={alone - 0.55} to={end}>of 54 commands right</Line>
      <Line now={now} x={140} y={634} size={46} weight={450} color="var(--ink-soft)" from={alone - 0.5} to={both - 0.6}>words alone</Line>
      <Line now={now} x={140} y={634} size={46} weight={450} color="var(--ink-soft)" from={both - 0.3} to={once - 0.1}>words and movement</Line>
      <Line now={now} x={140} y={634} size={46} weight={450} color="var(--ink-soft)" from={once + 0.2} to={end}>after teaching each one once</Line>
      <Line now={now} x={140} y={882} size={34} weight={450} color="var(--ink-soft)" from={p[7]!.start + 0.6} to={end}>Test clips: computer-made signers</Line>

      <Tag now={now} x={1235} y={180} from={at(9, 'Sign-Speak') - 0.3} to={p[9]!.end - 0.2}>Camera picture goes to <b>Sign-Speak</b></Tag>
      <Tag now={now} x={430} y={860} from={at(9, 'movements')} to={p[9]!.end - 0.2}>Movements stay on this PC</Tag>
      <Line now={now} x={1180} y={292} size={50} weight={620} from={list - 0.05} to={p[9]!.end - 0.3}>Any app. Any button.</Line>
      <Line now={now} x={1570} y={858} size={38} weight={450} color="var(--ink-soft)" from={list + 0.8} to={p[9]!.end - 0.3}>and dozens more</Line>
      {ACTIONS.map((a, i) => (
        <Line key={a} now={now} x={1180 + (i % 2) * 390} y={384 + Math.floor(i / 2) * 78} size={38} weight={520} from={list + i * 0.06} to={p[9]!.end - 0.3}>{a}</Line>
      ))}

      <Line now={now} x={120} y={300} size={190} weight={620} from={at(10, 'SignOS') - 0.05} to={1e9}>SignOS</Line>
      <Line now={now} x={130} y={560} size={56} weight={520} from={at(10, 'Use your')} to={1e9}>Use your computer in</Line>
      <Line now={now} x={130} y={628} size={56} weight={520} from={at(10, 'Use your') + 0.08} to={1e9}>your own language</Line>
      <Line now={now} x={130} y={756} size={38} weight={520} color="var(--blue-deep)" from={at(10, 'own language', 'end')} to={1e9}>{address}</Line>
    </>
  )
}

export const Film: React.FC<FilmProps> = ({ spoken, voices, heard, recording, address }) => {
  const { fps } = useVideoConfig()
  const now = useCurrentFrame() / fps
  // The 3D screen writes with the film's font, so nothing is drawn before it is there.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const wait = delayRender('fonts')
    void Promise.all([document.fonts.load('720 100px "Hanken Grotesk Variable"'), document.fonts.load('20px "Segoe UI Variable Text"')]).then(() => {
      setReady(true)
      continueRender(wait)
    })
    return () => continueRender(wait)
  }, [])
  const t = times(spoken, heard)
  const { shot, desk } = direct(t, now)
  const real = t.parts[8]!
  const showing = now > real.start - 0.35 && now < real.end + 0.7
  const said = captions(t).find((c) => now >= c.from - 0.08 && now < c.to)
  return (
    <AbsoluteFill className="film">
      {ready && (
        <World shot={shot}>
          {showing ? (
            <div className="recording">
              {recording ? (
                <Sequence from={Math.round((real.start + 0.6) * fps)} layout="none">
                  <OffthreadVideo src={staticFile(recording)} muted style={{ width: 1280, height: 800 }} />
                </Sequence>
              ) : (
                <div style={{ width: 1280, height: 800, display: 'grid', placeItems: 'center', background: '#d3ecfb', fontSize: 40 }}>[Recording of the real app goes here]</div>
              )}
            </div>
          ) : (
            <Desktop desk={desk}>
              <Bar {...barAt(t, now)} />
            </Desktop>
          )}
        </World>
      )}
      <Text t={t} now={now} address={address} />
      {said && (
        <div className="caption">
          <span>{said.text}</span>
        </div>
      )}
      <Sound t={t} voices={voices} />
    </AbsoluteFill>
  )
}
