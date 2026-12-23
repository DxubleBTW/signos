import { useEffect, useRef } from 'react'
import { motionOn, onMotion } from '../motion'
import { createPoser, place, POSES, type Joints, type PoseName } from './skeleton'

/**
 * The hand on the page. It is an SVG, so it is in the HTML before any script runs, works without WebGL,
 * and takes its colors from the tokens. The same drawing shows a pose or a hand from the tracker.
 */

const FINGERS = [
  [17, 18, 19, 20],
  [13, 14, 15, 16],
  [9, 10, 11, 12],
  [5, 6, 7, 8],
  [1, 2, 3, 4]
] as const
const PALM = [0, 1, 5, 9, 13, 17]

/** The lines of one hand: the palm, then each finger. A folded finger also gets its own outline, or a fist would be a blob. */
export function lines(j: Joints): { palm: string; fingers: { d: string; folded: boolean }[] } {
  const at = (i: number) => `${j[i * 3]!.toFixed(3)} ${(-j[i * 3 + 1]!).toFixed(3)}`
  const far = (a: number, b: number) => Math.hypot(j[a * 3]! - j[b * 3]!, j[a * 3 + 1]! - j[b * 3 + 1]!, j[a * 3 + 2]! - j[b * 3 + 2]!)
  return {
    palm: `M${PALM.map(at).join('L')}Z`,
    fingers: FINGERS.map((f) => ({
      d: `M${f.map(at).join('L')}`,
      folded: f[0] === 1 ? far(4, 9) < 0.75 : far(f[3], 0) < far(f[1], 0) * 1.05
    }))
  }
}

function Drawn({ joints }: { joints: Joints }) {
  const { palm, fingers } = lines(joints)
  return (
    <g>
      <path className="hand-edge hand-palm" d={palm} />
      {fingers.map((f, i) => (
        <path key={i} className="hand-edge" d={f.d} />
      ))}
      <path className="hand-skin hand-palm" d={palm} />
      {fingers.map((f, i) => (
        <g key={i} className={f.folded ? 'folded' : undefined}>
          <path className="hand-crease" d={f.d} />
          <path className="hand-skin" d={f.d} />
        </g>
      ))}
    </g>
  )
}

/** Moves the drawing without React, because this happens on every frame. */
function redraw(g: SVGGElement, joints: Joints): void {
  const { palm, fingers } = lines(joints)
  const kids = g.children
  kids[0]!.setAttribute('d', palm)
  kids[6]!.setAttribute('d', palm)
  fingers.forEach((f, i) => {
    kids[1 + i]!.setAttribute('d', f.d)
    const part = kids[7 + i]!
    part.setAttribute('class', f.folded ? 'folded' : '')
    for (const p of part.children) p.setAttribute('d', f.d)
  })
}

export type Wish = PoseName | 'drum'

export interface HandProps {
  pose: Wish
  /** Leans toward the pointer. */
  lean?: boolean
  /** Counts up for each push, for example a high five. */
  pushes?: number
}

export function Hand({ pose, lean = false, pushes = 0 }: HandProps) {
  const svg = useRef<SVGSVGElement>(null)
  const wish = useRef(pose)
  const wake = useRef(() => {})
  const push = useRef(0)
  wish.current = pose

  useEffect(() => wake.current(), [pose])
  useEffect(() => {
    if (pushes && motionOn()) push.current = 1
    wake.current()
  }, [pushes])

  useEffect(() => {
    const el = svg.current!
    const g = el.firstElementChild as SVGGElement
    const poser = createPoser(POSES[wish.current === 'drum' ? 'open' : (wish.current as PoseName)])
    const look = { x: 0, y: 0, toX: 0, toY: 0 }
    let [frame, last, seen] = [0, 0, false]

    const draw = (now: number): void => {
      frame = 0
      const base = POSES[wish.current === 'drum' ? 'open' : (wish.current as PoseName)]
      if (!motionOn()) {
        poser.jump(base)
        redraw(g, place(base))
        last = 0
        return
      }
      const dt = Math.min(0.04, last ? (now - last) / 1000 : 0.016)
      last = now
      const ease = 1 - Math.exp(-dt / 0.1)
      look.x += (look.toX - look.x) * ease
      look.y += (look.toY - look.y) * ease
      const goal = { ...base, curl: [...base.curl] as typeof base.curl }
      const t = now / 1000
      if (wish.current === 'drum') goal.curl.forEach((c, i) => (goal.curl[i] = c + Math.max(0, Math.sin(now / 230 - i * 0.75)) * 0.42))
      else if (base.curl[3] < 0.6) goal.curl.forEach((c, i) => (goal.curl[i] = c + 0.05 + 0.05 * Math.sin(t * 1.4 - i * 0.6)))
      goal.roll += 0.035 * Math.sin(t * 0.9) - look.x * 0.16
      goal.yaw += look.x * 0.6
      goal.pitch += look.y * 0.35 - push.current * 0.7
      push.current *= Math.exp(-dt / 0.12)
      poser.step(goal, dt)
      redraw(g, place(poser.pose()))
      if (seen && !document.hidden) frame = requestAnimationFrame(draw)
    }
    wake.current = () => {
      if (frame || !seen || document.hidden) return
      last = 0
      frame = requestAnimationFrame(draw)
    }
    const watch = new IntersectionObserver(([e]) => {
      seen = e!.isIntersecting
      wake.current()
    })
    watch.observe(el)
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      look.toX = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth / 2)))
      look.toY = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight / 2)))
    }
    const show = () => wake.current()
    if (lean) addEventListener('pointermove', move, { passive: true })
    document.addEventListener('visibilitychange', show)
    const off = onMotion(show)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      removeEventListener('pointermove', move)
      document.removeEventListener('visibilitychange', show)
      off()
    }
  }, [lean])

  return (
    <svg ref={svg} className="hand" viewBox="-1.65 -2.5 3.1 3" aria-hidden="true" focusable="false">
      <Drawn joints={place(POSES[pose === 'drum' ? 'open' : pose])} />
    </svg>
  )
}

export interface Seen {
  /** From 0 to 1 across the picture. */
  x: number
  y: number
}
/** Hands from the camera or a clip, in the picture where they were seen. `draw` is called from outside, once for each picture. */
export function createSeenHands(svg: SVGSVGElement) {
  const NS = 'http://www.w3.org/2000/svg'
  const make = (): SVGGElement => {
    const g = document.createElementNS(NS, 'g')
    const path = (cls: string) => {
      const p = document.createElementNS(NS, 'path')
      p.setAttribute('class', cls)
      return p
    }
    g.append(path('hand-edge hand-palm'), ...FINGERS.map(() => path('hand-edge')), path('hand-skin hand-palm'))
    for (const _ of FINGERS) {
      const part = document.createElementNS(NS, 'g')
      part.append(path('hand-crease'), path('hand-skin'))
      g.append(part)
    }
    svg.append(g)
    return g
  }
  const groups = [make(), make()]
  const flat = new Float32Array(63)
  return (hands: readonly (readonly Seen[])[], wide: number, mirror: boolean): void => {
    groups.forEach((g, n) => {
      const hand = hands[n]
      g.style.display = hand ? '' : 'none'
      if (!hand) return
      // The pen is as thick as the hand is big, so a hand far away stays a hand.
      const palm = Math.hypot((hand[0]!.x - hand[9]!.x) * wide, hand[0]!.y - hand[9]!.y) || 0.1
      const size = Math.max(palm, 0.09)
      hand.forEach((p, i) => {
        flat[i * 3] = ((mirror ? 1 - p.x : p.x) * wide) / size
        flat[i * 3 + 1] = -p.y / size
      })
      g.setAttribute('transform', `scale(${size.toFixed(4)})`)
      redraw(g, flat)
    })
  }
}
