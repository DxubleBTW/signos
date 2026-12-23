import { motionOn, onMotion } from '../motion'
import { createJelly, type Jelly } from './jelly'
import { createPaint, type BallShape, type HandShape, type Paint } from './paint'
import { createPit, type Box, type Circle, type Pit } from './pit'
import { createPoser, place, POSES, type Joints, type Pose, type PoseName } from './skeleton'

/**
 * The live part of the page: one canvas, one hand that moves from section to section, and balls with weight.
 * React only says where things may be. Everything here reads the page once and then draws.
 */

export interface TrackedHand {
  /** In palms, from the wrist. */
  joints: Joints
  /** The wrist, in pixels from the top left of the anchor, and the size of a palm. */
  x: number
  y: number
  palm: number
}
export interface Soft {
  /** Where, in palms from the middle of the hand, and how big. */
  x: number
  y: number
  r: number
  tone: number
  seed: number
}
export interface Anchor {
  /** `drum` moves the fingers, `no` shakes the hand. Null keeps the hand away. */
  pose: PoseName | 'drum' | 'no' | null
  /** Leans toward the pointer. */
  lean?: boolean
  /** Bigger or smaller than what fits. */
  size?: number
  soft?: readonly Soft[]
  /** Draws nothing outside the box. */
  clip?: boolean
  /** Moves by itself on the page, for example inside something that sticks. */
  live?: boolean
  /** Hands from a camera or a clip. They take the place of the drawn hand. */
  hands?: () => readonly TrackedHand[] | null
  onSlap?: () => void
}
export interface PitOptions {
  count: (w: number, h: number) => number
  sizes: readonly [number, number]
  /** How far above the bottom of the element the floor is. */
  floor: number
}
interface Placed {
  el: HTMLElement
  now: Anchor
  /** On the page, not in the window. */
  box: Box
  soft: { spec: Soft; jelly: Jelly }[]
}
interface PlacedPit {
  el: HTMLElement
  options: PitOptions
  box: Box
  solids: Box[]
  pit: Pit
  settled: boolean
}
interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  tone: number
  left: number
}
export interface Tick {
  dt: number
  time: number
  /** Pixels the page moved since the last frame. */
  scrolled: number
  pointer: { x: number; y: number; vx: number } | null
}

/** Drawn above and below the window too, so a fast scroll never shows a cut edge. */
const OVER = 160
const TIPS = [4, 8, 12, 16, 20]

const pageBox = (el: Element): Box => {
  const r = el.getBoundingClientRect()
  return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }
}

function createWorld() {
  const anchors = new Set<Placed>()
  const pits = new Set<PlacedPit>()
  const ticks = new Set<(t: Tick) => void>()
  let canvas: HTMLCanvasElement | null = null
  let paint: Paint | null = null
  let frame = 0
  let last = 0
  let stale = true
  let blank = false
  let lastScroll = 0

  /** In the window. Null when the pointer is away. */
  let mouse: { x: number; y: number; vx: number; vy: number; touch: boolean } | null = null
  const look = { x: 0, y: 0 }
  let grabbed: { pit: PlacedPit; x: number; y: number; at: number } | null = null
  let drops: Drop[] = []

  const poser = createPoser()
  let current: Placed | null = null
  const show = { at: 0, speed: 0 }
  const squash = { at: 0, speed: 0 }
  let wobble = 0
  let shakeAt = -1e9
  let lastPose: Anchor['pose'] = null
  /** What the balls bump into, and what a slap hits. In page pixels. */
  let flesh: Circle[] = []

  // Lower detail for slow computers. `slow` counts late frames.
  let detail = 1
  let slow = 0

  function measure(): void {
    stale = false
    for (const a of anchors) a.box = pageBox(a.el)
    for (const p of pits) {
      p.box = pageBox(p.el)
      p.solids = [...p.el.querySelectorAll('[data-solid]')].map((el) => {
        const b = pageBox(el)
        // Letters are smaller than their line. The balls should rest on the letters.
        const cut = Number((el as HTMLElement).dataset.solid) || 0
        return { x: b.x - p.box.x - 4, y: b.y - p.box.y + b.h * cut, w: b.w + 8, h: b.h * (1 - cut * 1.4) }
      })
      p.pit.fill(p.options.count(p.box.w, p.box.h))
    }
  }

  const inView = (b: Box, room = 0) => b.y + b.h > scrollY - room && b.y < scrollY + innerHeight + room

  /** The anchor that has the most of the window, as long as enough of it shows. */
  function choose(): Placed | null {
    let best: Placed | null = null
    let most = 0
    for (const a of anchors) {
      if (a.now.pose === null && !a.now.hands) continue
      const shown = Math.min(a.box.y + a.box.h, scrollY + innerHeight) - Math.max(a.box.y, scrollY)
      const part = shown / Math.min(a.box.h, innerHeight)
      if (part > 0.3 && part + (a === current ? 0.12 : 0) > most) [best, most] = [a, part]
    }
    return best
  }

  function goal(a: Anchor, now: number, still: boolean): Pose {
    const base = POSES[a.pose === 'drum' || a.pose === 'no' || a.pose === null ? 'open' : a.pose]
    if (still) return base
    const t = now / 1000
    const p: Pose = { ...base, curl: [...base.curl] }
    const loose = base.curl[3] < 0.6
    p.curl.forEach((c, i) => {
      if (a.pose === 'drum') p.curl[i] = c + Math.max(0, Math.sin(now / 230 - i * 0.75)) * 0.42
      else if (loose) p.curl[i] = c + 0.045 + 0.045 * Math.sin(t * 1.4 - i * 0.6)
    })
    p.roll += 0.035 * Math.sin(t * 0.9)
    p.yaw += 0.05 * Math.sin(t * 0.7)
    if (a.lean) {
      p.yaw += look.x * 0.6
      p.pitch += look.y * 0.35
      p.roll -= look.x * 0.13
    }
    const age = now - shakeAt
    if (age < 1100) p.roll += Math.sin(age / 75) * 0.34 * (1 - age / 1100)
    return p
  }

  function burst(x: number, y: number, count: number, speed: number, size: number): void {
    if (!motionOn()) return
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5
      const v = speed * (0.45 + Math.random() * 0.75)
      drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35, r: size * (0.4 + Math.random() * 0.8), tone: i % 5, left: 1 })
    }
  }

  function draw(now: number): void {
    frame = 0
    const still = !motionOn()
    const dt = still ? 0 : Math.min(0.05, Math.max(0.001, (now - last) / 1000))
    if (!still && last && now - last > 1) {
      slow = Math.max(0, slow + (now - last > 24 ? 1 : -0.6))
      if (slow > 26 && detail > 0.5) [detail, slow] = [detail - 0.17, 0]
    }
    last = now
    const scrolled = scrollY - lastScroll
    lastScroll = scrollY
    if (stale) measure()
    for (const a of anchors) if (a.now.live) a.box = pageBox(a.el)

    const pointer = mouse && !still ? { x: mouse.x, y: mouse.y + scrollY, vx: mouse.vx } : null
    if (!still) for (const cb of ticks) cb({ dt, time: now / 1000, scrolled, pointer })
    if (mouse) [mouse.vx, mouse.vy] = [mouse.vx * 0.8, mouse.vy * 0.8]
    if (paint && canvas) render(now, dt, still, scrolled)
    if (!still && !document.hidden) frame = requestAnimationFrame(draw)
  }

  function render(now: number, dt: number, still: boolean, scrolled: number): void {
    const top = scrollY - OVER
    const width = document.documentElement.clientWidth
    const height = innerHeight + OVER * 2
    const seenPits = [...pits].filter((p) => inView(p.box, 60))
    const wanted = choose()
    const seenSoft = [...anchors].filter((a) => a.now.soft && inView(a.box, 120))

    // The hand leaves its old place before it shows up in the new one.
    if (still) [current, show.at] = [wanted, wanted ? 1 : 0]
    else if (wanted !== current) {
      show.at -= dt * 7
      if (show.at <= 0.02 || !current) {
        show.at = show.speed = 0
        current = wanted
        if (wanted) squash.speed += 3
      }
    } else if (current) {
      show.speed += ((1 - show.at) * 170 - show.speed * 13) * dt
      show.at += show.speed * dt
    }

    if (!seenPits.length && !current && !seenSoft.length && !drops.length) {
      if (blank) return
      blank = true
      paint!.begin(width, height, 0.2)
      return
    }
    blank = false
    canvas!.style.transform = `translate3d(0, ${top}px, 0)`
    paint!.begin(width, height, Math.min(devicePixelRatio, 1.75) * detail)

    const ease = 1 - Math.exp(-dt / 0.09)
    const [lx, ly] = mouse && current ? [(mouse.x - current.box.x - current.box.w / 2) / (innerWidth / 2), (mouse.y + scrollY - current.box.y - current.box.h / 2) / (innerHeight / 2)] : [0, 0]
    look.x += (Math.max(-1, Math.min(1, lx)) - look.x) * ease
    look.y += (Math.max(-1, Math.min(1, ly)) - look.y) * ease
    squash.speed += (-squash.at * 420 - squash.speed * 12) * dt
    squash.at += squash.speed * dt
    wobble *= Math.exp(-dt / 0.35)

    // Where the hand is.
    const shapes: HandShape[] = []
    flesh = []
    if (current) {
      const { now: a, box } = current
      if (a.pose !== lastPose) {
        if (a.pose === 'no') shakeAt = now
        if (lastPose !== null) squash.speed += 3.4
        lastPose = a.pose
      }
      const tracked = a.hands?.()
      if (tracked) {
        for (const h of tracked) shapes.push({ joints: h.joints, x: box.x + h.x, y: box.y + h.y - top, palm: h.palm, wobble: 0, mark: 0, fat: 0.86 })
      } else if (a.pose !== null) {
        if (still) poser.jump(goal(a, now, true))
        else poser.step(goal(a, now, false), dt)
        const pose = poser.pose()
        const joints = place(pose)
        for (let i = 0; i < joints.length; i += 3) {
          joints[i]! *= 1 + squash.at * 0.55
          joints[i + 1]! *= 1 - squash.at * 0.8
        }
        const palm = Math.min(box.h / 3.05, box.w / 2.75) * (a.size ?? 1) * Math.max(0, show.at)
        const bob = still ? 0 : Math.sin(now / 900) * palm * 0.025
        if (palm > 2)
          shapes.push({
            joints,
            x: box.x + box.w / 2 - 0.02 * palm,
            y: box.y + box.h / 2 + 0.86 * palm + bob - top,
            palm,
            wobble,
            mark: Math.max(0, 1 - Math.max(...pose.curl) * 2.2),
            fat: 1
          })
      }
      for (const s of shapes) {
        const at = (i: number) => ({ x: s.x + s.joints[i * 3]! * s.palm, y: s.y + top - s.joints[i * 3 + 1]! * s.palm })
        for (let i = 1; i < 21; i++) flesh.push({ ...at(i), r: s.palm * 0.19 * s.fat })
        const [w, k, p] = [at(0), at(5), at(17)]
        flesh.push({ x: (w.x + k.x + p.x) / 3, y: (w.y + k.y + p.y) / 3, r: s.palm * 0.5 })
      }
    }

    const cut = (a: Placed) => paint!.clip(a.now.clip ? { x: a.box.x, y: a.box.y - top, w: a.box.w, h: a.box.h } : null)
    for (const a of seenSoft) {
      const palm = Math.min(a.box.h / 3.05, a.box.w / 2.75)
      cut(a)
      for (const { spec, jelly } of a.soft) {
        const at = { x: a.box.x + a.box.w / 2 + spec.x * palm, y: a.box.y + a.box.h / 2 + spec.y * palm, r: spec.r * palm }
        jelly.step(dt, at, { finger: mouse && !still ? { x: mouse.x, y: mouse.y + scrollY } : null, solids: [] })
        if (!still) jelly.wake()
        if (Math.abs(scrolled) > 30) jelly.shove(0, Math.max(-60, Math.min(60, -scrolled * 0.5)))
        paint!.blob({ x: at.x, y: at.y - top, edge: jelly.edge([]).map((q) => ({ x: q.x, y: q.y - top })), tone: spec.tone, alpha: 1 })
      }
    }
    paint!.clip(null)

    const list: BallShape[] = []
    for (const p of seenPits) {
      const { box, pit } = p
      const over = mouse && !still && !mouse.touch ? { x: mouse.x - box.x, y: mouse.y + scrollY - box.y } : null
      const bodies: Circle[] = flesh.map((c) => ({ x: c.x - box.x, y: c.y - box.y, r: c.r }))
      if (over && !grabbed && over.y > 0 && over.y < box.h) bodies.push({ ...over, r: 24 })
      const world = { w: box.w, h: box.h - p.options.floor, bodies, solids: p.solids }
      if (still) {
        // The picture without motion has every ball where it would come to rest.
        if (!p.settled) for (let t = 0; t < 7; t += 1 / 30) pit.step(1 / 30, world)
        p.settled = true
      } else {
        p.settled = false
        if (Math.abs(scrolled) > 24) pit.shove(0, Math.max(-260, Math.min(120, -Math.abs(scrolled) * 2.2)))
        if (over || flesh.length) pit.wake()
        if (!pit.resting()) pit.step(dt, world)
      }
      for (const b of pit.balls) {
        const y = b.y + box.y - top
        if (y > -80 && y < height + 80) list.push({ x: b.x + box.x, y, r: b.r * b.grow, tone: b.tone, vx: b.vx, vy: b.vy, alpha: 1 })
      }
    }
    drops = drops.filter((d) => d.left > 0)
    for (const d of drops) {
      d.vy += 1300 * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.left -= dt * 1.5
    }
    paint!.balls(list, true)
    if (current) cut(current)
    for (const s of shapes) paint!.hand(s, now / 1000)
    paint!.clip(null)
    paint!.balls(
      drops.map((d) => ({ x: d.x, y: d.y - top, r: d.r * Math.min(1, Math.max(0, d.left) * 2), tone: d.tone, vx: d.vx, vy: d.vy, alpha: 1 })),
      false
    )
  }

  /** Draws again soon. While motion is on, that happens by itself. */
  function wake(): void {
    if (!frame && !document.hidden) {
      if (!last || performance.now() - last > 200) last = performance.now()
      frame = requestAnimationFrame(draw)
    }
  }
  function changed(): void {
    stale = true
    for (const p of pits) p.settled = false
    wake()
  }

  const busy = (e: Event) => (e.target as Element | null)?.closest?.('a, button, input, label, select, textarea, video, summary, [data-hands-off]')
  const pitAt = (x: number, y: number) => [...pits].find((p) => x > p.box.x && x < p.box.x + p.box.w && y > p.box.y && y < p.box.y + p.box.h)

  function onMove(e: PointerEvent): void {
    const [x, y] = [e.clientX, e.clientY]
    mouse = { x, y, vx: mouse ? x - mouse.x : 0, vy: mouse ? y - mouse.y : 0, touch: e.pointerType === 'touch' }
    if (grabbed) grabbed.pit.pit.drag(x - grabbed.pit.box.x, y + scrollY - grabbed.pit.box.y)
  }
  function onDown(e: PointerEvent): void {
    if (!motionOn() || e.button !== 0 || busy(e)) return
    const [x, y] = [e.clientX, e.clientY + scrollY]
    const pit = pitAt(x, y)
    if (pit?.pit.grab(x - pit.box.x, y - pit.box.y)) {
      grabbed = { pit, x, y, at: performance.now() }
      if (e.pointerType !== 'touch') e.preventDefault()
      return
    }
    if (flesh.some((c) => Math.hypot(c.x - x, c.y - y) < c.r * 1.25)) slap(x, y)
    else for (const a of anchors) for (const { jelly } of a.soft) if (inView(a.box)) jelly.slap(x, y)
  }
  function onUp(e: PointerEvent): void {
    if (!grabbed) return
    const { pit, x, y, at } = grabbed
    const ball = pit.pit.release()
    grabbed = null
    // A quick press without a drag pops the ball.
    if (ball && e.type === 'pointerup' && performance.now() - at < 260 && Math.hypot(e.clientX - x, e.clientY + scrollY - y) < 7) {
      burst(ball.x + pit.box.x, ball.y + pit.box.y, 9, 330, ball.r * 0.34)
      pit.pit.pop(ball)
    }
  }
  function slap(x: number, y: number): void {
    squash.speed += 9
    wobble = 1
    burst(x, y, 14, 520, 9)
    for (const p of pits) if (inView(p.box)) p.pit.shove(0, -760, { x: x - p.box.x, y: y - p.box.y, r: 620 })
    for (const { jelly } of current?.soft ?? []) jelly.shove(0, -160)
    current?.now.onSlap?.()
  }

  return {
    /** Starts drawing on a canvas. Returns false when the browser cannot, and the page keeps its drawn pictures. */
    start(el: HTMLCanvasElement): { ok: boolean; stop(): void } {
      canvas = el
      canvas.style.height = `calc(100vh + ${OVER * 2}px)`
      paint = createPaint(canvas)
      lastScroll = scrollY
      const leave = () => (mouse = null)
      const lost = (e: Event) => {
        e.preventDefault()
        paint = null
        document.documentElement.dataset.gl = 'off'
      }
      const found = () => {
        paint = createPaint(el)
        document.documentElement.dataset.gl = paint ? 'on' : 'off'
      }
      const scroll = () => !motionOn() && wake()
      const watch = new ResizeObserver(changed)
      watch.observe(document.body)
      const unmotion = onMotion(changed)
      void document.fonts?.ready.then(changed)
      const on = [
        [window, 'pointermove', onMove],
        [window, 'pointerdown', onDown],
        [window, 'pointerup', onUp],
        [window, 'pointercancel', onUp],
        [document.documentElement, 'pointerleave', leave],
        [window, 'scroll', scroll],
        [window, 'resize', changed],
        [document, 'visibilitychange', wake],
        [el, 'webglcontextlost', lost],
        [el, 'webglcontextrestored', found]
      ] as const
      for (const [t, name, cb] of on) t.addEventListener(name, cb as EventListener, name === 'pointerdown' || name.startsWith('webgl') ? undefined : { passive: true })
      changed()
      return {
        ok: paint !== null,
        stop() {
          cancelAnimationFrame(frame)
          frame = 0
          for (const [t, name, cb] of on) t.removeEventListener(name, cb as EventListener)
          watch.disconnect()
          unmotion()
          paint = canvas = null
        }
      }
    },
    /** A place where the hand can be. `now` may be changed at any time; call `wake` after it. */
    anchor(el: HTMLElement, now: Anchor): () => void {
      const placed: Placed = { el, now, box: pageBox(el), soft: (now.soft ?? []).map((spec) => ({ spec, jelly: createJelly(spec.seed) })) }
      anchors.add(placed)
      changed()
      return () => {
        anchors.delete(placed)
        if (current === placed) current = null
      }
    },
    pit(el: HTMLElement, options: PitOptions): { pit: Pit; remove(): void } {
      const pit = createPit(0, options.sizes, 11 + pits.size * 5)
      const placed: PlacedPit = { el, options, box: pageBox(el), solids: [], pit, settled: false }
      pits.add(placed)
      changed()
      return { pit, remove: () => void pits.delete(placed) }
    },
    /** For the soft edges and other things that move with the page. Not called while motion is off. */
    onTick(cb: (t: Tick) => void): () => void {
      ticks.add(cb)
      return () => void ticks.delete(cb)
    },
    wake: changed,
    /** Splashes at a place on the page. */
    burst,
    /** A push for the hand, for things that happen without the pointer. */
    bump(amount = 5) {
      squash.speed += amount
      wobble = Math.min(1, wobble + amount / 10)
    },
    /** For tests and for tuning. */
    stats: () => ({ detail, balls: [...pits].map((p) => p.pit.balls.length), hand: flesh.length > 0, tips: TIPS.map((i) => flesh[i - 1]) })
  }
}

export const world = createWorld()
