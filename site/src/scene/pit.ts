/**
 * Balls with weight, as in the app (src/renderer/lib/pit.ts), with two more things a page needs:
 * a ball can be held and thrown, and the pit can be nudged by scrolling. It knows nothing about the screen.
 */
export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  /** Which color to paint it with. */
  tone: number
  /** Grows from 0 to 1 when it appears. */
  grow: number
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
  /** Things that push and are never pushed back: the hand and the pointer. */
  bodies: readonly Circle[]
  /** Text. Balls land on it and never cover it. */
  solids: readonly Box[]
}

const GRAVITY = 1500
const BOUNCE = 0.46
const STEP = 1 / 120
const SLOW = 12
export const TONES = 5

/** `seed` makes every run the same, for tests. */
export function createPit(count: number, sizes: readonly [number, number], seed = 7) {
  let s = Math.floor(seed) || 1
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 5; i++) random()
  let still = 0
  let left = 0
  let wanted = count
  let held: { i: number; x: number; y: number } | null = null
  const balls: Ball[] = []

  const drop = (i: number, w: number): Ball => ({
    x: (0.06 + 0.88 * random()) * w,
    y: -60 - i * 46 - random() * 80,
    vx: (random() - 0.5) * 160,
    vy: 0,
    r: sizes[0] + (sizes[1] - sizes[0]) * random() ** 1.9,
    tone: i % TONES,
    grow: 1
  })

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
    balls.forEach((b, i) => {
      b.grow = Math.min(1, b.grow + STEP * 4)
      if (held?.i === i) {
        // Follows the pointer on a stiff spring, so letting go throws it.
        b.vx += ((held.x - b.x) * 420 - b.vx * 30) * STEP
        b.vy += ((held.y - b.y) * 420 - b.vy * 30) * STEP
      } else b.vy += GRAVITY * STEP
      b.vx *= 0.9965
      b.x += b.vx * STEP
      b.y += b.vy * STEP
    })
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i]!
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j]!
        const dx = b.x - a.x
        const dy = b.y - a.y
        const reach = a.r + b.r
        if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue
        const d = Math.hypot(dx, dy) || 0.01
        const deep = reach - d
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
          push(b, dx / d, dy / d, Math.min(b.r + c.r - d, 14))
          b.vx *= 0.985
        }
      }
      for (const box of solids) {
        const px = Math.max(box.x, Math.min(box.x + box.w, b.x))
        const py = Math.max(box.y, Math.min(box.y + box.h, b.y))
        const [dx, dy] = [b.x - px, b.y - py]
        const d = Math.hypot(dx, dy)
        if (d === 0) push(b, 0, -1, b.y - box.y + b.r)
        else if (d < b.r) {
          push(b, dx / d, dy / d, b.r - d)
          b.vx *= 0.992
        }
      }
      if (b.x < b.r) push(b, 1, 0, b.r - b.x)
      if (b.x > w - b.r) push(b, -1, 0, b.x - w + b.r)
      if (b.y > h - b.r) {
        push(b, 0, -1, b.y - h + b.r)
        b.vx *= 0.985
      }
    }
  }

  const find = (x: number, y: number) => balls.findIndex((b) => Math.hypot(b.x - x, b.y - y) < b.r + 5)

  return {
    balls: balls as readonly Ball[],
    step(dt: number, world: World) {
      while (balls.length < wanted) balls.push(drop(balls.length % 24, world.w))
      if (balls.length > wanted) balls.length = wanted
      const before = balls.map((b) => [b.x, b.y] as const)
      left = Math.min(left + dt, 0.05)
      while (left >= STEP) {
        tick(world)
        left -= STEP
      }
      const fastest = Math.max(0, ...balls.map((b, i) => Math.hypot(b.x - before[i]![0], b.y - before[i]![1]))) / Math.max(dt, 1e-3)
      still = fastest < SLOW && !held ? still + dt : 0
    },
    /** True once nothing has moved for a while, so the work can stop. */
    resting: () => still > 0.4 && balls.length >= wanted,
    wake: () => void (still = 0),
    /** How many balls there should be. New ones fall in from above. */
    fill(n: number) {
      wanted = n
      still = 0
    },
    shove(vx: number, vy: number, around?: Circle) {
      still = 0
      for (const b of balls) {
        const near = around ? Math.max(0, 1 - Math.hypot(b.x - around.x, b.y - around.y) / around.r) : 1
        b.vx += vx * near * (0.6 + 0.8 * random())
        b.vy += vy * near * (0.6 + 0.8 * random())
      }
    },
    grab(x: number, y: number): boolean {
      const i = find(x, y)
      if (i < 0) return false
      held = { i, x, y }
      still = 0
      return true
    },
    drag(x: number, y: number) {
      if (held) held = { ...held, x, y }
    },
    /** Lets go. Returns the ball that was held. */
    release(): Ball | null {
      const b = held && balls[held.i]
      held = null
      return b ?? null
    },
    holding: () => held !== null,
    /** Pops one ball. Another one falls in from above. */
    pop(ball: Ball) {
      const i = balls.indexOf(ball)
      if (i >= 0) balls[i] = { ...drop(0, 1), x: ball.x, r: ball.r, tone: ball.tone }
      still = 0
    }
  }
}
export type Pit = ReturnType<typeof createPit>
