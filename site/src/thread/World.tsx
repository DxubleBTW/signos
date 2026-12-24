import { createContext, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useMotion } from '../motion'
import { clamp, ease, mix, onFrame, spring, type Spring } from './frame'
import { color, drawLine, sharpen } from './hand'
import { cameraAt, footAt, LENGTH, PLACES, restOf, SCENES, shotAt, type SceneId } from './plan'
import { crossings, knot, KNOT_WIDE, route, strip, trace, traceText, type Cross, type Point, type Way } from './shape'

/**
 * The world: seven scenes on one large sheet, and one ribbon that runs through all of them.
 * With motion on, scrolling moves a camera along the ribbon. Without it, the scenes are a plain column and the ribbon is a still picture.
 * Scrolling is always the browser's own.
 */

interface Box {
  x: number
  y: number
  w: number
  h: number
}
/** Everything the ribbon and the camera share with the scenes. There is one world on a page. */
interface Live {
  goTo(scene: SceneId, atOnce?: boolean): void
  /** Ties or loosens the knot. */
  tie(tied: boolean): void
  /** Sends a wave along the ribbon from a place on the screen. */
  shake(x: number, y: number, force: number): void
}
const live: { now: Live; tied: boolean } = { now: { goTo: () => undefined, tie: () => undefined, shake: () => undefined }, tied: true }
export const world = {
  goTo: (scene: SceneId, atOnce = false) => live.now.goTo(scene, atOnce),
  tie: (tied: boolean) => live.now.tie(tied),
  shake: (x: number, y: number, force = 1) => live.now.shake(x, y, force)
}

/** True while the scenes are spread out and the camera moves. */
const Spread = createContext(false)
export const useSpread = (): boolean => useContext(Spread)
/** A low window has no room for whole scenes. The same numbers are in public/motion.js and world.css. */
export const LOWEST = 560

interface Line {
  points: Point[]
  widths: number[]
  marks: Record<string, number>
  /** The part that can be tied, as places in `points`. */
  tie: [number, number]
  knotSize: number
  width: number
}

function boxOf(root: HTMLElement, name: string): Box {
  let el = root.querySelector<HTMLElement>(`[data-anchor=${name}]`)!
  const box = { x: 0, y: 0, w: el.offsetWidth, h: el.offsetHeight }
  while (el && el !== root) {
    box.x += el.offsetLeft
    box.y += el.offsetTop
    el = el.offsetParent as HTMLElement
  }
  return box
}

/** Where the ribbon runs. Every corner comes from something on the page, so it fits any window. */
function layOut(root: HTMLElement, spread: boolean): { line: Line; pours: Point[][]; blues: Box[] } {
  const W = root.offsetWidth
  const at = Object.fromEntries(['top', 'sign', 'hand', 'end', 'avatar', 'ask', 'rail', 'drive', 'window', 'knot', 'palm'].map((n) => [n, boxOf(root, n)])) as Record<string, Box>
  const { top, sign, hand, end, avatar, ask, rail, drive, window: win, knot: tie, palm } = at as Record<'top' | 'sign' | 'hand' | 'end' | 'avatar' | 'ask' | 'rail' | 'drive' | 'window' | 'knot' | 'palm', Box>
  const w = clamp(W * 0.062, 30, 104)
  const thin = clamp(w * 0.6, 18, 60)
  const r = w * 1.35
  // On phones the title starts at a fifth of the width, and the ribbon stays left of it.
  const x0 = Math.max(w * 0.9, W > 760 ? avatar.x - w * (W > 900 ? 0.4 : 0) : Math.min(avatar.x, W * 0.2 - w * 0.8))
  const yBase = avatar.y + avatar.h
  const pour = sign.y - (top.y + top.h) || 0
  const y0 = top.y + top.h + Math.max(pour, 60)
  const half = w / 2
  const [L, T, R, B] = [ask.x - half + 2, ask.y - half + 2, ask.x + ask.w + half - 2, ask.y + ask.h + half - 2]
  const yRail = rail.y + rail.h / 2
  const yTie = tie.y + tie.h / 2
  const xHide = drive.x + drive.w - w * 1.4
  const ways: Way[] = spread
    ? [
        { x: x0, y: y0 - 4, w },
        { x: x0, y: yBase, r, w, mark: 'base' },
        { x: avatar.x + avatar.w, y: yBase, w, mark: 'past' },
        { x: mix(avatar.x + avatar.w, L, 0.5), y: yBase, r, w },
        { x: L - w, y: B, r, w },
        { x: L + w * 1.5, y: B, w, mark: 'frame' },
        { x: R, y: B, r: w, w },
        { x: R, y: T, r: w, w, mark: 'over' },
        { x: L, y: T, r: w, w },
        { x: L, y: B - half + 16, w, mark: 'framed' },
        { x: L, y: yRail, r, w, mark: 'rail' },
        { x: xHide, y: yRail, r, w },
        { x: xHide, y: yTie, r, w, mark: 'railEnd' },
        { x: tie.x + tie.w + w * 2, y: yTie, w, mark: 'near' },
        { x: tie.x + tie.w, y: yTie, w: thin, mark: 'tie' },
        { x: tie.x, y: yTie, w: thin, mark: 'tied' },
        { x: win.x + win.w - 6, y: yTie, w: thin, mark: 'window' },
        { x: win.x + win.w * 0.5, y: yTie, r: 60, w: thin },
        { x: win.x + win.w * 0.5, y: win.y + win.h + (hand.y - win.y - win.h) * 0.5, r, w: thin },
        { x: palm.x, y: win.y + win.h + (hand.y - win.y - win.h) * 0.5, r, w: thin },
        { x: palm.x, y: hand.y, w: thin, mark: 'hand' }
      ]
    : [
        { x: x0, y: y0 - 4, w },
        { x: x0, y: yBase, r, w, mark: 'base' },
        { x: R, y: yBase, r, w, mark: 'past' },
        { x: R, y: B, r: w, w, mark: 'frame' },
        { x: L, y: B, r: w, w },
        { x: L, y: T, r: w, w, mark: 'over' },
        { x: R - w + 1, y: T, r: 4, w, mark: 'framed' },
        { x: R - w + 1, y: yRail, r, w, mark: 'rail' },
        { x: L + w, y: yRail, r, w, mark: 'railEnd' },
        { x: L + w, y: drive.y + drive.h + w * 1.2, r, w },
        { x: W - w * 0.8, y: drive.y + drive.h + w * 1.2, r, w },
        { x: W - w * 0.8, y: yTie, r, w, mark: 'near' },
        { x: tie.x + tie.w, y: yTie, w: thin, mark: 'tie' },
        { x: tie.x, y: yTie, w: thin, mark: 'tied' },
        { x: win.x + win.w - 6, y: yTie, w: thin, mark: 'window' },
        { x: win.x + win.w * 0.5, y: yTie, r: 60, w: thin },
        { x: win.x + win.w * 0.5, y: win.y + win.h + 40, r: 40, w: thin },
        { x: palm.x, y: win.y + win.h + 40, r: 40, w: thin },
        { x: palm.x, y: hand.y, w: thin, mark: 'hand' }
      ]
  const { points, widths, marks, step } = route(ways)
  const index = Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, Math.round(v / step)]))
  // The part with the knot gets more points, because a tied ribbon is longer than a straight one.
  const N = 140
  const [i0, i1] = [index.tie!, index.tied!]
  const straight = Array.from({ length: N + 1 }, (_, i) => ({ x: mix(points[i0]!.x, points[i1]!.x, i / N), y: yTie }))
  const all = [...points.slice(0, i0), ...straight, ...points.slice(i1 + 1)]
  const thick = [...widths.slice(0, i0), ...straight.map(() => thin), ...widths.slice(i1 + 1)]
  for (const k in index) if (index[k]! >= i1) index[k]! += N - (i1 - i0)

  /** The first screen drains into the ribbon, and the ribbon pours into the last one. */
  const pourOut = (y: number, to: number, x: number, wide: number): Point[] => {
    const side = (from: number, end: number) =>
      Array.from({ length: 25 }, (_, i) => {
        const t = i / 24
        return { x: end + (from - end) * (1 - t) ** 3.2, y: y + (to - y) * t ** 1.25 }
      })
    // Wider than the window, because the camera steps back here.
    return [...side(-W * 0.2, x - wide / 2), ...side(W * 1.2, x + wide / 2).reverse()]
  }
  const pours = [pourOut(top.y + top.h - 2, y0, x0, w)]
  if (end.y - (hand.y + hand.h) > 80) pours.push(pourOut(end.y + 2, hand.y + hand.h - 40, W * footAt(W), w))
  return { line: { points: all, widths: thick, marks: index, tie: [i0, i0 + N], knotSize: Math.min(thin * 1.65, tie.w / KNOT_WIDE), width: w }, pours, blues: [top, end] }
}

/** Puts the knot into the line. Returns the places where it crosses itself. */
function tieUp({ points, tie: [i0, i1], knotSize }: Line, tight: number): Cross[] {
  const [a, b] = [points[i0 - 1]!, points[i1 + 1]!]
  const tied = knot({ x: a.x, y: a.y }, { x: b.x, y: b.y }, knotSize, tight, i1 - i0)
  tied.forEach((p, i) => (points[i0 + i] = p))
  return tight < 0.12 ? [] : crossings(tied, (n) => n % 2 === 0).map((c) => ({ over: c.over + i0, under: c.under + i0 }))
}

/** Which mark the ribbon has reached at the start and the end of each rest. */
const REACH: [string, string][] = [
  ['start', 'start'],
  ['past', 'past'],
  ['framed', 'framed'],
  ['railEnd', 'railEnd'],
  ['window', 'window'],
  ['hand', 'hand'],
  ['hand', 'hand']
]
/** How far the hand line is ahead of the ribbon, in points of ten pixels. */
const LEAD = 16

export function World({ children }: { children: ReactNode }) {
  const motion = useMotion()
  const [spread, setSpread] = useState(false)
  const track = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const still = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const fits = () => {
      const now = motion && innerHeight >= LOWEST
      document.documentElement.dataset.world = now ? 'on' : 'off'
      setSpread(now)
    }
    fits()
    addEventListener('resize', fits)
    return () => removeEventListener('resize', fits)
  }, [motion])

  // The still picture, for a page without motion.
  useEffect(() => {
    if (spread) return
    const root = sheet.current!
    const draw = () => {
      const { line, pours } = layOut(root, false)
      const bridges = crossings(line.points.slice(0, line.tie[0]))
      const crossed = [...bridges, ...tieUp(line, live.tied ? 1 : 0)]
      const svg = still.current!
      svg.setAttribute('viewBox', `0 0 ${root.offsetWidth} ${root.offsetHeight}`)
      const end = live.tied ? line.tie[1] + 3 : line.marks.window!
      const piece = (a: number, b: number, more = 0) => traceText(strip(line.points.slice(a, b), line.widths.slice(a, b).map((v) => v + more)), true)
      const parts: [string, string][] = [
        ['still-hand', traceText(line.points.slice(end - 2, line.marks.hand))],
        ['still-blue', pours.map((p) => traceText(p, true)).join('')],
        ['still-blue', piece(0, end)],
        ...crossed.flatMap(({ over, under }): [string, string][] => {
          const near = Math.ceil(line.widths[under]! / 14)
          return [
            ['still-gap', piece(over - near, over + near, 10)],
            ['still-blue', piece(over - near - 2, over + near + 2)]
          ]
        })
      ]
      svg.replaceChildren(
        ...parts.map(([kind, d]) => {
          const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
          p.setAttribute('class', kind)
          p.setAttribute('d', d)
          return p
        })
      )
      header()
    }
    const header = () => {
      const [first, last] = [root.querySelector('[data-anchor=top]')!.getBoundingClientRect(), root.querySelector('[data-anchor=end]')!.getBoundingClientRect()]
      document.documentElement.dataset.over = first.bottom > 40 || (last.top < 24 && last.bottom > 40) ? 'blue' : 'light'
    }
    const goTo = (scene: SceneId, atOnce = false) => root.querySelector(`#${scene}`)!.scrollIntoView({ behavior: atOnce || !motion ? 'auto' : 'smooth' })
    live.now = {
      goTo,
      tie(tied) {
        live.tied = tied
        draw()
      },
      shake: () => undefined
    }
    const watch = new ResizeObserver(draw)
    watch.observe(root)
    addEventListener('scroll', header, { passive: true })
    return () => {
      watch.disconnect()
      removeEventListener('scroll', header)
    }
  }, [spread, motion])

  // The camera.
  useEffect(() => {
    if (!spread) return
    const root = sheet.current!
    const paper = canvas.current!
    const ctx = paper.getContext('2d')!
    let [vw, vh] = [0, 0]
    let plan = layOut(root, true)
    let crossed: Cross[] = []
    let bridges: Cross[] = []
    let bend = new Float32Array(0)
    let push = new Float32Array(0)
    const knotted: Spring = { at: live.tied ? 1 : 0, speed: 0 }
    let at = 0
    let blue = 0
    let orange = 0
    let dirty = true
    let restless = 0
    let mouse: Point | null = null
    let view = { x: 0, y: 0, zoom: 1 }

    const scrolled = () => clamp((scrollY - track.current!.offsetTop) / vh, 0, LENGTH)
    const measure = () => {
      ;({ w: vw, h: vh } = sharpen(paper, root.offsetWidth, root.offsetHeight))
      plan = layOut(root, true)
      bridges = crossings(plan.line.points)
      crossed = tieUp(plan.line, knotted.at)
      bend = new Float32Array(plan.line.points.length)
      push = new Float32Array(plan.line.points.length)
      dirty = true
    }
    const markAt = (name: string) => (name === 'start' ? 0 : plan.line.marks[name]!)
    const reach = (where: number) => {
      for (let i = 0; i < SCENES.length; i++) {
        const [from, to] = restOf(i)
        if (where <= to || i === SCENES.length - 1) return mix(markAt(REACH[i]![0]), markAt(REACH[i]![1]), clamp((where - from) / (to - from)))
        const next = restOf(i + 1)[0]
        if (where < next) return mix(markAt(REACH[i]![1]), markAt(REACH[i + 1]![0]), clamp((where - to) / ((next - to) * 0.92)))
      }
      return 0
    }
    /** The lines arrive in time, but never faster than the eye can follow. */
    const follow = (from: number, to: number, time: number, fastest: number, dt: number) => {
      const next = ease(from, to, time, dt)
      return Math.abs(to - next) < 0.3 ? to : from + clamp(next - from, -fastest * dt, fastest * dt)
    }

    const wave = (a: number, b: number): boolean => {
      let most = 0
      for (let i = Math.max(1, a); i < Math.min(bend.length - 1, b); i++) push[i] = (push[i]! + 0.3 * (bend[i - 1]! + bend[i + 1]! - 2 * bend[i]!) - 0.012 * bend[i]!) * 0.955
      for (let i = Math.max(1, a); i < Math.min(bend.length - 1, b); i++) {
        bend[i] = clamp(bend[i]! + push[i]!, -70, 70)
        most = Math.max(most, Math.abs(bend[i]!), Math.abs(push[i]!) * 4)
      }
      return most > 0.15
    }
    const normal = (i: number): Point => {
      const [a, b] = [plan.line.points[Math.max(0, i - 1)]!, plan.line.points[Math.min(plan.line.points.length - 1, i + 1)]!]
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
      return { x: -(b.y - a.y) / d, y: (b.x - a.x) / d }
    }
    const toWorld = (x: number, y: number): Point => ({ x: view.x + (x - vw / 2) / view.zoom, y: view.y + (y - vh / 2) / view.zoom })
    const pluck = (p: Point, vx: number, vy: number, wide: number) => {
      const { points, widths } = plan.line
      for (let i = 1; i < Math.min(points.length - 1, blue); i++) {
        const q = points[i]!
        const near = 1 - Math.hypot(q.x - p.x, q.y - p.y) / (widths[i]! * 0.5 + wide)
        if (near <= 0) continue
        const n = normal(i)
        push[i] = clamp(push[i]! + (vx * n.x + vy * n.y) * near * 0.1, -9, 9)
      }
      restless = 1
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && !e.isPrimary) return
      const p = toWorld(e.clientX, e.clientY)
      if (mouse) pluck(p, clamp(p.x - mouse.x, -40, 40), clamp(p.y - mouse.y, -40, 40), 26)
      mouse = p
    }

    const draw = () => {
      const { points, widths, tie } = plan.line
      const k = paper.width / vw
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, paper.width, paper.height)
      ctx.setTransform(k * view.zoom, 0, 0, k * view.zoom, k * (vw / 2 - view.x * view.zoom), k * (vh / 2 - view.y * view.zoom))
      const [halfW, halfH] = [vw / 2 / view.zoom + 160, vh / 2 / view.zoom + 160]
      const seen = (p: Point) => Math.abs(p.x - view.x) < halfW && Math.abs(p.y - view.y) < halfH
      const moved = (i: number): Point => {
        const b = bend[i]!
        const p = points[i]!
        if (Math.abs(b) < 0.05) return p
        const n = normal(i)
        return { x: p.x + n.x * b, y: p.y + n.y * b }
      }
      const fill = (a: number, b: number, more: number, paint: string) => {
        const [mid, wide]: [Point[], number[]] = [[], []]
        for (let i = Math.max(0, a); i < Math.min(points.length, b); i++) {
          mid.push(moved(i))
          wide.push(widths[i]! + more)
        }
        if (mid.length < 2) return
        ctx.fillStyle = paint
        ctx.beginPath()
        strip(mid, wide).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.closePath()
        ctx.fill()
      }
      const stop = mix(plan.line.marks.window!, tie[1] + 3, clamp(knotted.at))
      const head = Math.min(blue, stop)
      const tip = Math.min(points.length - 1, orange)

      // The hand line first, so the ribbon covers it from behind.
      const from = Math.max(0, Math.floor(head) - 1)
      if (tip > from + 1) {
        const lead: Point[] = []
        for (let i = from; i <= tip; i++) if (seen(points[i]!) || i === from) lead.push(moved(i))
        if (lead.length > 1)
          drawLine(ctx, () => {
            ctx.beginPath()
            trace(ctx, lead)
          }, clamp(vw * 0.0075, 6, 11), color('trace'), null)
      }
      ctx.fillStyle = color('blue')
      for (const pour of plan.pours) {
        const [top, low] = [pour[0]!.y, pour[24]!.y]
        if (Math.max(top, low) < view.y - halfH || Math.min(top, low) > view.y + halfH) continue
        ctx.beginPath()
        pour.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.fill()
      }
      // Only the pieces in the picture.
      let a = -1
      for (let i = 0; i <= Math.ceil(head); i++) {
        const show = i < head && i < points.length && seen(points[i]!)
        if (show && a < 0) a = i
        if (!show && a >= 0) {
          fill(a, i + 1, 0, color('blue'))
          a = -1
        }
      }
      for (const [list, gap] of [[bridges, 14], [crossed, 14 * clamp(knotted.at)]] as const)
        for (const { over, under } of list) {
          const near = Math.ceil(widths[under]! / 14)
          if (head < over || !seen(points[over]!)) continue
          const end = Math.min(over + near, Math.ceil(head))
          // The gap opens once the ribbon is all the way over. A ribbon that ends here just joins.
          const open = gap * clamp((head - over - near) / near)
          if (open) fill(over - near, end, open, color('ground'))
          fill(over - near - 2, Math.min(end + 2, Math.ceil(head)), 0, color('blue'))
        }
    }

    let first = true
    const frame = (_: number, dt: number) => {
      const goal = scrolled()
      const was = at
      at = first ? goal : Math.abs(goal - at) < 0.0004 ? goal : ease(at, goal, 0.1, dt)
      const [toBlue, toOrange] = [reach(at), Math.min(plan.line.marks.hand!, reach(at + 0.16) + (at > restOf(0)[1] ? LEAD : 0))]
      if (first) [blue, orange] = [toBlue, toOrange]
      const [b0, o0] = [blue, orange]
      blue = follow(blue, toBlue, 0.2, 420, dt)
      orange = follow(orange, toOrange, 0.09, 700, dt)
      if (spring(knotted, live.tied ? 1 : 0, 120, 0.42, dt)) {
        crossed = tieUp(plan.line, knotted.at)
        dirty = true
      }
      if (at !== was || first) {
        const c = cameraAt(at)
        view = { x: (c.x + 0.5) * vw, y: (c.y + 0.5) * vh, zoom: c.zoom }
        const [tx, ty] = [vw / 2 - view.x * c.zoom, vh / 2 - view.y * c.zoom]
        root.style.transform = `translate(${tx}px, ${ty}px) scale(${c.zoom})`
        // The canvas is in the world, between the avatar and the words, but it always fills the window.
        paper.style.transform = `translate(${-tx / c.zoom}px, ${-ty / c.zoom}px) scale(${1 / c.zoom})`
        const { scene, way } = shotAt(at)
        const here = String(way > 0.5 ? scene + 1 : scene)
        if (root.dataset.at !== here) root.dataset.at = here
        const top = view.y + (32 - vh / 2) / c.zoom
        const over = top < vh || top > PLACES.end[1] * vh ? 'blue' : 'light'
        const state = document.documentElement.dataset
        if (state.over !== over) state.over = over
        // The header steps aside while the camera travels.
        const moving = way > 0.14 && way < 0.8 ? '' : undefined
        if (state.moving !== moving) moving === undefined ? delete state.moving : (state.moving = moving)
        dirty = true
      }
      if (blue !== b0 || orange !== o0) dirty = true
      if (restless) {
        restless = wave(1, Math.ceil(blue)) ? 1 : 0
        dirty = true
      }
      first = false
      if (dirty) draw()
      dirty = false
    }

    const goTo = (scene: SceneId, atOnce = false) => {
      const [from, to] = restOf(SCENES.indexOf(scene))
      scrollTo({ top: track.current!.offsetTop + (from + (to - from) * 0.35) * vh, behavior: atOnce ? 'instant' : 'smooth' })
      if (atOnce) {
        at = scrolled()
        first = true
      }
    }
    live.now = {
      goTo,
      tie: (tied) => void (live.tied = tied),
      shake(x, y, force) {
        const p = toWorld(x, y)
        pluck(p, 34 * force, 34 * force, 90)
      }
    }
    // Moving on with the keyboard brings the camera along.
    const onFocus = (e: FocusEvent) => {
      const scene = (e.target as HTMLElement).closest<HTMLElement>('.scene')
      if (!scene) return
      const i = SCENES.indexOf(scene.id as SceneId)
      const { scene: here, way } = shotAt(scrolled())
      if (i !== here || way > 0) goTo(scene.id as SceneId, true)
    }
    const onHash = () => {
      const id = location.hash.slice(1) as SceneId
      if (SCENES.includes(id)) goTo(id, true)
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(root)
    for (const el of root.querySelectorAll('[data-anchor]')) watch.observe(el)
    if (location.hash) onHash()
    const stop = onFrame(frame)
    addEventListener('pointermove', onMove, { passive: true })
    addEventListener('hashchange', onHash)
    root.addEventListener('focusin', onFocus)
    return () => {
      stop()
      watch.disconnect()
      removeEventListener('pointermove', onMove)
      removeEventListener('hashchange', onHash)
      root.removeEventListener('focusin', onFocus)
      root.style.transform = ''
      delete document.documentElement.dataset.moving
    }
  }, [spread])

  return (
    <Spread value={spread}>
      <div ref={track} className="track" style={{ '--screens': LENGTH + 1 } as React.CSSProperties}>
        <div className="view">
          <div ref={sheet} className="world">
            <canvas ref={canvas} className="thread" aria-hidden="true" />
            <svg ref={still} className="thread-still" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              {/* Without scripts: a plain ribbon along the edge. */}
              <path className="still-plain" vectorEffect="non-scaling-stroke" d="M96 13V88" />
            </svg>
            {children}
          </div>
        </div>
      </div>
    </Spread>
  )
}

/** One screen of the world. `data-in` is set while it is in view, and starts what moves in it. */
export function Scene({ id, blue = false, title, children }: { id: SceneId; blue?: boolean; title: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current!
    const watch = new IntersectionObserver(([e]) => el.toggleAttribute('data-in', e!.isIntersecting && e!.intersectionRatio > 0.3), { threshold: [0, 0.3, 0.31, 0.5] })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const [col, row] = PLACES[id]
  return (
    <section ref={ref} id={id} className={blue ? 'scene scene-blue' : 'scene'} data-anchor={id === 'ask' || id === 'drive' ? undefined : id} aria-labelledby={title} style={{ '--col': col, '--row': row } as React.CSSProperties}>
      {children}
    </section>
  )
}

/** A heading that comes in word by word. The words stay plain text. */
export function Words({ children }: { children: string }) {
  return children.split(' ').map((w, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="w">
        <span style={{ '--i': i } as React.CSSProperties}>{w}</span>
      </span>
    </Fragment>
  ))
}

/** True while an element is in view. What cannot be seen does not have to move. */
export function useSeen<T extends Element>(ref: React.RefObject<T | null>, threshold = 0.1): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  return seen
}
