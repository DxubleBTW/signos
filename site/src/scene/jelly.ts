/** From the app, src/renderer/lib/jelly.ts. A copy, because the app is being restyled and the site must not change with it. */
import type { Box, Circle } from './pit'

/** The big soft shapes behind the drawn hand. Pure motion: it knows nothing about the screen. */

export const JELLY_POINTS = 40
/** How long it goes on moving by itself after something touched it, in seconds. */
const CALM = 2.4

interface Point {
  x: number
  y: number
}
export interface Touch {
  /** The mouse, when it is over the picture. */
  finger: Point | null
  /** Text. A shape rests on it and never goes behind it. */
  solids: readonly Box[]
}

/** One shape. Its edge is a ring of springs, so a push travels around it. */
export function createJelly(seed: number) {
  let s = Math.floor(seed * 7919) + 1
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  random()
  const phase = [random(), random(), random()].map((v) => v * Math.PI * 2)
  const out = new Array<number>(JELLY_POINTS).fill(0)
  const speed = new Array<number>(JELLY_POINTS).fill(0)
  const off = { x: 0, y: 0, vx: 0, vy: 0 }
  let time = random() * 10
  let energy = 1
  let home: Circle = { x: 0, y: 0, r: 0 }

  const shape = (a: number) => 1 + 0.16 * (Math.sin(2 * a + phase[0]! + time * 0.9) * 0.6 + Math.sin(3 * a + phase[1]! - time * 0.7) * 0.5 + Math.sin(5 * a + phase[2]! + time) * 0.16)

  return {
    step(dt: number, at: Circle, { finger }: Touch) {
      home = at
      energy *= Math.exp(-dt / CALM)
      time += dt * Math.min(1, energy * 2)
      off.vx += (-off.x * 90 - off.vx * 5) * dt
      off.vy += (-off.y * 90 - off.vy * 5) * dt
      off.x += off.vx * dt
      off.y += off.vy * dt
      const [cx, cy] = [at.x + off.x, at.y + off.y]
      const before = out.slice()
      for (let i = 0; i < JELLY_POINTS; i++) {
        const a = (i / JELLY_POINTS) * Math.PI * 2
        let goal = 0
        if (finger && at.r) {
          const far = shape(a) * at.r
          const near = Math.hypot(cx + Math.cos(a) * far - finger.x, cy + Math.sin(a) * far - finger.y) / (at.r * 0.55)
          // From inside it stretches toward the mouse, from outside it is dented.
          const inside = Math.hypot(finger.x - cx, finger.y - cy) < far
          goal = (inside ? 0.24 : -0.3) * Math.exp(-(near ** 2))
        }
        const beside = (before[(i + 1) % JELLY_POINTS]! + before[(i + JELLY_POINTS - 1) % JELLY_POINTS]!) / 2 - before[i]!
        speed[i]! += ((goal - before[i]!) * 130 + beside * 900 - speed[i]! * 6.5) * dt
        out[i] = Math.max(-0.45, Math.min(0.5, before[i]! + speed[i]! * dt))
      }
    },
    /** Throws the whole shape. Its edge lags behind. */
    shove(vx: number, vy: number) {
      energy = 1
      off.vx += vx
      off.vy += vy
      const r = home.r || 1
      for (let i = 0; i < JELLY_POINTS; i++) {
        const a = (i / JELLY_POINTS) * Math.PI * 2
        speed[i]! -= ((Math.cos(a) * vx + Math.sin(a) * vy) / r) * 0.5
      }
    },
    /** A slap at a point, when it is on the shape. */
    slap(x: number, y: number): boolean {
      const [dx, dy] = [x - home.x - off.x, y - home.y - off.y]
      if (Math.hypot(dx, dy) > home.r) return false
      energy = 1
      for (let i = 0; i < JELLY_POINTS; i++) {
        const a = (i / JELLY_POINTS) * Math.PI * 2
        speed[i]! += -5 * Math.cos(a - Math.atan2(dy, dx)) + 2.5 * Math.cos(2 * a)
      }
      return true
    },
    wake: () => void (energy = Math.max(energy, 0.5)),
    resting: () => energy < 0.02 && Math.hypot(off.vx, off.vy) < 2 && speed.every((v) => Math.abs(v) < 0.02),
    /** Its edge, in pixels. */
    edge(solids: readonly Box[]): Point[] {
      return out.map((d, i) => {
        const a = (i / JELLY_POINTS) * Math.PI * 2
        const r = home.r * (shape(a) + d)
        const p = { x: home.x + off.x + Math.cos(a) * r, y: home.y + off.y + Math.sin(a) * r }
        for (const box of solids) if (p.x > box.x && p.x < box.x + box.w && p.y > box.y) p.y = box.y
        return p
      })
    }
  }
}

export type Jelly = ReturnType<typeof createJelly>
