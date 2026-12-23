/** The balls around the drawn hand. Pure motion: it knows nothing about the screen. */

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  /** Which of the flat tones to paint it with. */
  tone: number
}
export interface Circle {
  x: number
  y: number
  r: number
}
export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export interface World {
  w: number
  h: number
  /** Things that push and are never pushed back: the hand and the mouse. */
  bodies: Circle[]
  /** Text. Balls land on it and never cover it. */
  solids: Box[]
}

const GRAVITY = 1500
const BOUNCE = 0.42
const STEP = 1 / 120
const SLOW = 14

export const TONES = 3

/** `seed` makes every run the same, for tests and pictures. */
export function createPit(count: number, seed = Math.random() * 1e6) {
  let s = Math.floor(seed) || 1
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  let still = 0
  let left = 0

  const drop = (i: number, w: number): Ball => ({
    x: (0.08 + 0.84 * random()) * w,
    y: -40 - i * 34 - random() * 60,
    vx: (random() - 0.5) * 120,
    vy: 0,
    r: 9 + 19 * random() ** 1.4,
    tone: i % TONES
  })
  const balls: Ball[] = []

  /** Moves a ball out of something and turns its speed around. */
  const push = (b: Ball, nx: number, ny: number, depth: number) => {
    b.x += nx * depth
    b.y += ny * depth
    const into = b.vx * nx + b.vy * ny
    if (into < 0) {
      const back = (into < -60 ? 1 + BOUNCE : 1) * into
      b.vx -= back * nx
      b.vy -= back * ny
    }
  }

  const tick = ({ w, h, bodies, solids }: World) => {
    for (const b of balls) {
      b.vy += GRAVITY * STEP
      b.vx *= 0.996
      b.x += b.vx * STEP
      b.y += b.vy * STEP
    }
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i]!
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j]!
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy) || 0.01
        const deep = a.r + b.r - d
        if (deep <= 0) continue
        const [nx, ny] = [dx / d, dy / d]
        const share = (b.r * b.r) / (a.r * a.r + b.r * b.r)
        a.x -= nx * deep * share
        a.y -= ny * deep * share
        b.x += nx * deep * (1 - share)
        b.y += ny * deep * (1 - share)
        const into = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (into < 0) {
          const back = into * (into < -60 ? 1 + BOUNCE : 1)
          a.vx += back * nx * share
          a.vy += back * ny * share
          b.vx -= back * nx * (1 - share)
          b.vy -= back * ny * (1 - share)
        }
      }
    }
    for (const b of balls) {
      for (const c of bodies) {
        const [dx, dy] = [b.x - c.x, b.y - c.y]
        const d = Math.hypot(dx, dy) || 0.01
        if (d < b.r + c.r) {
          push(b, dx / d, dy / d, b.r + c.r - d)
          b.vx *= 0.98
        }
      }
      for (const box of solids) {
        const px = Math.max(box.x, Math.min(box.x + box.w, b.x))
        const py = Math.max(box.y, Math.min(box.y + box.h, b.y))
        const [dx, dy] = [b.x - px, b.y - py]
        const d = Math.hypot(dx, dy)
        if (d === 0) push(b, 0, -1, b.y - box.y + b.r)
        else if (d < b.r) push(b, dx / d, dy / d, b.r - d)
      }
      if (b.x < b.r) push(b, 1, 0, b.r - b.x)
      if (b.x > w - b.r) push(b, -1, 0, b.x - w + b.r)
      if (b.y > h - b.r) {
        push(b, 0, -1, b.y - h + b.r)
        b.vx *= 0.985
      }
    }
  }

  return {
    balls: balls as readonly Ball[],
    step(dt: number, world: World) {
      while (balls.length < count) balls.push(drop(balls.length, world.w))
      const before = balls.map((b) => [b.x, b.y] as const)
      left = Math.min(left + dt, 0.05)
      while (left >= STEP) {
        tick(world)
        left -= STEP
      }
      const fastest = Math.max(...balls.map((b, i) => Math.hypot(b.x - before[i]![0], b.y - before[i]![1]))) / Math.max(dt, 1e-3)
      still = fastest < SLOW ? still + dt : 0
    },
    /** True once nothing has moved for a while, so drawing can stop. */
    resting: () => still > 0.35,
    wake: () => void (still = 0),
    shove(vx: number, vy: number) {
      still = 0
      for (const b of balls) {
        b.vx += vx * (0.7 + 0.6 * random())
        b.vy += vy * (0.7 + 0.6 * random())
      }
    },
    /** Pops the ball at a point. Another one falls in from above. */
    pop(x: number, y: number): Ball | null {
      const at = balls.findIndex((b) => Math.hypot(b.x - x, b.y - y) < b.r + 4)
      if (at < 0) return null
      const gone = balls[at]!
      const next = drop(0, 1)
      balls[at] = { ...next, x: gone.x, r: gone.r, tone: gone.tone }
      still = 0
      return gone
    }
  }
}

export type Pit = ReturnType<typeof createPit>
