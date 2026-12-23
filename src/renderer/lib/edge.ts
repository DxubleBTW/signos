import type { Point } from '@realtime/motion'

/**
 * The soft edge around the picture. It does for signing what a volume meter does for a voice:
 * it swells where the hands move, so the user sees that SignOS sees them. It also shows what SignOS is doing.
 */

/** wait: ready. sign: reading. work: thinking or doing. ask: a question. stop: something went wrong. */
export type Mood = 'wait' | 'sign' | 'work' | 'ask' | 'stop'

export const EDGE_POINTS = 96
/** The most it can grow, in pixels. */
export const EDGE_MAX = 18
const REST = 5

/** Around a box from the middle of its top, clockwise, as a point and the direction that leads out. */
export function around(at: number, w: number, h: number, r: number): { x: number; y: number; nx: number; ny: number } {
  const corner = (Math.PI * r) / 2
  const [sw, sh] = [w - 2 * r, h - 2 * r]
  let d = (((at % 1) + 1) % 1) * (2 * sw + 2 * sh + 4 * corner)
  const parts: [number, (t: number) => { x: number; y: number; nx: number; ny: number }][] = [
    [sw / 2, (t) => ({ x: w / 2 + t, y: 0, nx: 0, ny: -1 })],
    [corner, (t) => arc(w - r, r, -Math.PI / 2 + t / r, r)],
    [sh, (t) => ({ x: w, y: r + t, nx: 1, ny: 0 })],
    [corner, (t) => arc(w - r, h - r, t / r, r)],
    [sw, (t) => ({ x: w - r - t, y: h, nx: 0, ny: 1 })],
    [corner, (t) => arc(r, h - r, Math.PI / 2 + t / r, r)],
    [sh, (t) => ({ x: 0, y: h - r - t, nx: -1, ny: 0 })],
    [corner, (t) => arc(r, r, Math.PI + t / r, r)],
    [sw / 2, (t) => ({ x: r + t, y: 0, nx: 0, ny: -1 })]
  ]
  for (const [length, part] of parts) {
    if (d <= length) return part(d)
    d -= length
  }
  return { x: w / 2, y: 0, nx: 0, ny: -1 }
}

const arc = (cx: number, cy: number, a: number, r: number) => ({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) })

export function createEdge() {
  const now = new Array<number>(EDGE_POINTS).fill(REST)
  const speed = new Array<number>(EDGE_POINTS).fill(0)
  let last: { points: Point[]; at: number } | null = null
  /** Each hand, from 0 to 1 across the picture, and how fast it moves. */
  let hands: { x: number; y: number; energy: number }[] = []
  let time = 0
  let kick = 0

  return {
    /** The middle of every hand in the newest camera frame. */
    see(points: Point[], at: number) {
      const before = last
      last = { points, at }
      const dt = before ? (at - before.at) / 1000 : 0
      hands = points.map((p) => {
        if (!before || dt <= 0 || dt > 0.5 || !before.points.length) return { ...p, energy: 0 }
        const moved = Math.min(...before.points.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))
        return { ...p, energy: Math.min(1, Math.max(0, moved / dt - 0.12) / 1.3) }
      })
    },
    /** A push from everywhere at once: a new word, a thing that worked. */
    bump(size: number) {
      kick = Math.max(kick, size)
    },
    /** How far each point stands out, in pixels. */
    step(dt: number, mood: Mood, { w, h }: { w: number; h: number }): number[] {
      time += dt
      kick *= Math.exp(-dt / 0.12)
      for (let i = 0; i < EDGE_POINTS; i++) {
        const at = i / EDGE_POINTS
        let goal = mood === 'stop' ? 2 : REST + kick
        if (mood === 'wait') goal += 1.6 * Math.sin(time * 2.2 + at * Math.PI * 4)
        if (mood === 'ask') goal += 1.6 * Math.sin(time * 3 + at * Math.PI * 6)
        if (mood === 'work') {
          const gap = Math.abs((((at - time * 0.6) % 1) + 1.5) % 1 - 0.5)
          goal += 12 * Math.exp(-((gap / 0.07) ** 2))
        }
        if (mood !== 'stop' && mood !== 'work') {
          const p = around(at, w, h, 28)
          for (const hand of hands) {
            const far = Math.hypot(p.x - hand.x * w, p.y - hand.y * h) / h
            goal += hand.energy * 16 * Math.exp(-((far / 0.42) ** 2)) * (0.75 + 0.25 * Math.sin(time * 17 + i))
          }
        }
        // A loose spring, so it wobbles after a quick move.
        speed[i]! += (goal - now[i]!) * 260 * dt - speed[i]! * 15 * dt
        now[i] = Math.max(0, Math.min(EDGE_MAX, now[i]! + speed[i]! * dt))
      }
      return now.slice()
    }
  }
}
