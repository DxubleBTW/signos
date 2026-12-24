import { Button } from '@astryxdesign/core/Button'
import { useEffect, useRef } from 'react'
import { DOWNLOAD_URL } from '../links'
import { useMotion } from '../motion'
import { clamp, mix, onFrame, smooth } from '../thread/frame'
import { color, drawLine, sharpen } from '../thread/hand'
import { fit, trace, type Point } from '../thread/shape'
import { Scene, useSeen, Words } from '../thread/World'
import { keep, LOOP, useYours, yours } from '../thread/yours'

/** The line from the first screen comes back and closes around the button. Draw a new one, and it flies there too. */

export function End() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const spot = useRef<HTMLSpanElement>(null)
  const again = useRef<() => void>(() => undefined)
  const seen = useSeen(canvas, 0.2)
  const motion = useMotion()
  const mine = useYours()

  useEffect(() => {
    if (!seen) return
    const paper = canvas.current!
    const area = paper.parentElement!
    const ctx = paper.getContext('2d')!
    let { w, h } = sharpen(paper, undefined, undefined, 1.5)
    /** Seconds since the line started. */
    let clock = motion ? -0.25 : 9
    let from: Point[] | null = null
    let line: Point[] = []
    let drawing: Point[] | null = null
    const goal = (): Point[] => {
      const b = spot.current!
      let [x, y] = [0, 0]
      for (let el: HTMLElement | null = b; el && el !== area; el = el.offsetParent as HTMLElement | null) [x, y] = [x + el.offsetLeft, y + el.offsetTop]
      const [px, py] = [Math.min(b.offsetWidth * 0.24, w * 0.06 + 12), b.offsetHeight * 0.62]
      return fit(yours() ?? LOOP, { x: x - px, y: y - py, w: b.offsetWidth + px * 2, h: b.offsetHeight + py * 2 })
    }
    line = goal()
    const draw = (dt: number) => {
      clock += dt
      ctx.clearRect(0, 0, w, h)
      const wide = clamp(w * 0.0085, 7, 13)
      const show = (points: Point[]) => points.length > 1 && drawLine(ctx, () => (ctx.beginPath(), trace(ctx, points)), wide, color('trace'), color('on-blue'))
      if (drawing) return show(drawing)
      if (from) {
        // The visitor's line flies to the button.
        const t = smooth(clamp(clock / 0.8))
        const n = line.length
        show(line.map((p, i) => ({ x: mix(from![Math.min(from!.length - 1, Math.round((i / n) * from!.length))]!.x, p.x, t), y: mix(from![Math.min(from!.length - 1, Math.round((i / n) * from!.length))]!.y, p.y, t) })))
        return
      }
      const t = clamp(clock / 1.25)
      const live = line.map((p, i) => ({ x: p.x + Math.sin(clock * 2.1 + i * 0.21) * 2.2 * (motion ? 1 : 0), y: p.y + Math.cos(clock * 1.8 + i * 0.27) * 2.2 * (motion ? 1 : 0) }))
      show(live.slice(0, Math.max(0, Math.round((1 - (1 - t) ** 2.4) * live.length))))
    }
    again.current = () => {
      from = null
      clock = motion ? 0 : 9
      if (!motion) draw(0)
    }
    const at = (e: PointerEvent): Point => {
      const r = paper.getBoundingClientRect()
      return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h }
    }
    const down = (e: PointerEvent) => {
      if (e.button || (e.target as Element).closest('a, button')) return
      drawing = [at(e)]
    }
    const move = (e: PointerEvent) => {
      if (!drawing) return
      const p = at(e)
      const last = drawing.at(-1)!
      if (Math.hypot(last.x - p.x, last.y - p.y) > 4) drawing.push(p)
      if (!motion) draw(0)
    }
    const up = () => {
      if (!drawing) return
      if (drawing.length > 14) {
        keep(drawing)
        from = motion ? drawing.slice(-140) : null
        line = goal()
        clock = motion ? 0 : 9
      }
      drawing = null
      if (!motion) draw(0)
    }
    const watch = new ResizeObserver(() => {
      ;({ w, h } = sharpen(paper, undefined, undefined, 1.5))
      line = goal()
      draw(0)
    })
    watch.observe(paper)
    watch.observe(spot.current!)
    area.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    const end = motion ? onFrame((_, dt) => draw(dt)) : () => undefined
    return () => {
      end()
      watch.disconnect()
      area.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [seen, motion])

  return (
    <Scene id="end" blue title="end-title">
      <div className="draw">
        <canvas ref={canvas} className="fill" aria-hidden="true" />
        <div className="end-text">
          <h2 id="end-title" className="huge">
            <Words>{mine ? 'This is your line.' : 'Your hands. Your line.'}</Words>
          </h2>
          <span ref={spot} className="invert get">
            <Button size="lg" label="Download for Windows" href={DOWNLOAD_URL} />
          </span>
          <div className="end-ways">
            <button type="button" className="text-button" onClick={() => again.current()}>
              Draw it again
            </button>
            <a className="quiet-link" href="/live">
              Try the live test
            </a>
          </div>
        </div>
      </div>
    </Scene>
  )
}
