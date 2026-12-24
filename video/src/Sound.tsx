import { Audio } from '@remotion/media'
import { interpolate, Sequence, staticFile, useVideoConfig } from 'remotion'
import { moments } from './bar'
import type { Times } from './time'

/** Everything you hear. The cues are the ones the picture uses, so a recorded voice moves both. */

/** second, file, how loud */
type Cue = [number, string, number]

function cues(t: Times): Cue[] {
  const m = moments(t)
  const p = t.parts
  const sign = t.at(0, 'sign to it')
  const meet = t.at(2, 'Now you') - 0.1
  const count = t.at(1, '22 of 23')
  const [alone, both, once] = [t.at(7, '25 right'), t.at(7, '48'), t.at(7, 'show it once')]
  const run = (n: number, from: number, step: number, loud: number): Cue[] => Array.from({ length: n }, (_, i) => [from + i * step, `note-${Math.min(8, Math.floor((i * 9) / n))}`, loud])
  const reads = (from: number): Cue => [from, 'pop', 0.3]
  const film = p[8]!.start + 0.6
  return [
    [0.05, 'lid', 0.5],
    [t.at(0, 'type') + 0.05, 'key', 0.75],
    [t.at(0, 'click') + 0.05, 'mouse', 0.65],
    [t.at(0, 'talk') + 0.05, 'mic', 0.45],
    [sign - 0.75, 'air', 0.35],
    [sign, 'bump', 0.75],
    [sign + 0.05, 'no', 0.32],
    ...run(11, count, 0.09, 0.22),
    [meet - 0.8, 'air', 0.4],
    [meet, 'done', 0.55],
    [m.signs + 0.05, 'air', 0.22],
    reads(m.close[0]),
    reads(m.close[1]),
    [m.asks, 'ask', 0.4],
    [m.thumb, 'hold', 0.16],
    [m.closes, 'done', 0.42],
    [m.open + 0.05, 'ask', 0.32],
    ...[1, 2, 3, 4].filter((s) => m.open + s < m.opens - 0.2).map((s): Cue => [m.open + s, 'key', 0.16]),
    [m.opens, 'done', 0.36],
    [m.closeAgain + 0.05, 'ask', 0.32],
    [m.dont, 'no', 0.36],
    [m.follows + 0.1, 'air', 0.25],
    [m.knew, 'ask', 0.42],
    [m.shows, 'air-down', 0.55],
    [m.shows + 0.15, 'done', 0.34],
    ...run(12, alone - 0.5, 0.046, 0.2),
    ...run(12, both - 0.3, 0.05, 0.28),
    [once + 0.25, 'done', 0.5],
    reads(film + 2.7),
    [film + 3.2, 'ask', 0.36],
    [film + 6.55, 'done', 0.42],
    [t.at(9, 'goes straight') - 0.1, 'air', 0.35],
    [t.at(9, 'Your movements'), 'pop', 0.4],
    ...run(12, t.at(9, 'only picks'), 0.06, 0.16),
    ...Array.from({ length: 6 }, (_, i): Cue => [p[10]!.start + 0.35 + i * 0.09, `note-${i + 2}`, 0.3]),
    [t.at(10, 'SignOS'), 'done', 0.6]
  ]
}

const Layer = ({ name, loud }: { name: string; loud: (second: number) => number }) => {
  const { fps } = useVideoConfig()
  return <Audio src={staticFile(`sound/music-${name}.m4a`)} volume={(f) => loud(f / fps)} />
}

export function Sound({ t, voices }: { t: Times; voices: (string | null)[] }) {
  const { fps } = useVideoConfig()
  const p = t.parts
  const line = (now: number, points: [number, number][]) => interpolate(now, points.map(([at]) => at), points.map(([, v]) => v), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  /** The music steps back while someone talks. */
  const under = (now: number) => {
    const gap = Math.min(...p.map((q, i) => (voices[i] ? Math.max(q.voice - now, now - q.voice - q.talk, 0) : 9)))
    return line(gap, [[0, 0.12], [0.45, 0.62]])
  }
  const all = (now: number) => under(now) * line(now, [[0, 0], [0.4, 1], [t.length - 2.2, 1], [t.length - 0.1, 0]])
  const meet = t.at(2, 'Now you') - 0.1
  return (
    <>
      {/* It starts with chords and the tune. Bass and drums come in when the webcam takes the line. */}
      <Layer name="soft" loud={(s) => 0.8 * all(s)} />
      <Layer name="plucks" loud={(s) => 0.75 * all(s) * line(s, [[p[1]!.start, 0.35], [p[1]!.start + 1.5, 0.8], [meet, 1]])} />
      <Layer name="low" loud={(s) => 0.9 * all(s) * line(s, [[meet - 0.15, 0], [meet, 1], [p[9]!.start - 0.2, 1], [p[9]!.start + 0.5, 0.45], [p[10]!.start - 0.1, 0.45], [p[10]!.start, 1]])} />
      {cues(t).map(([at, file, loud], i) => (
        <Sequence key={i} from={Math.round(at * fps)} durationInFrames={Math.round(2.2 * fps)} layout="none">
          <Audio src={staticFile(`sound/${file}.wav`)} volume={loud} />
        </Sequence>
      ))}
      {voices.map(
        (file, i) =>
          file && (
            <Sequence key={file} from={Math.round(p[i]!.voice * fps)} layout="none">
              <Audio src={staticFile(file)} volume={0.7} />
            </Sequence>
          )
      )}
    </>
  )
}
