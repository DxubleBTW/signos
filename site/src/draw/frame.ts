/** One animation loop for the whole page. It sleeps while nobody listens. */
type Tick = (now: number, dt: number) => void
const ticks = new Set<Tick>()
let id = 0
let last = 0

function run(now: number): void {
  // After a pause, things go on from where they were and do not jump. The first frame may have begun before `onFrame` was called.
  const dt = clamp((now - last) / 1000, 0, 0.05)
  last = now
  for (const t of [...ticks]) t(now, dt)
  id = ticks.size ? requestAnimationFrame(run) : 0
}

export function onFrame(t: Tick): () => void {
  ticks.add(t)
  if (!id) {
    last = performance.now()
    id = requestAnimationFrame(run)
  }
  return () => void ticks.delete(t)
}

/** Moves `from` toward `to`. `time` is how long it takes to cover about two thirds of the way, whatever the frame rate. */
export const ease = (from: number, to: number, time: number, dt: number): number => from + (to - from) * (1 - Math.exp(-dt / time))

export interface Spring {
  at: number
  speed: number
}
/** `stiff` around 200 is quick. `damp` near 1 does not overshoot, 0.5 wobbles. */
export function spring(s: Spring, to: number, stiff: number, damp: number, dt: number): boolean {
  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120)
    s.speed += (stiff * (to - s.at) - 2 * damp * Math.sqrt(stiff) * s.speed) * step
    s.at += s.speed * step
  }
  return Math.abs(to - s.at) > 0.001 || Math.abs(s.speed) > 0.001
}

export const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v))
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const smooth = (t: number): number => t * t * (3 - 2 * t)
