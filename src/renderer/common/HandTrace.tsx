import { useEffect, useRef } from 'react'
import { onHands } from '@realtime/hands'
import type { Point } from '@realtime/motion'
import { drawTrace, drawTrail, TIPS } from '../lib/hand'
import { calm } from './HandMark'

const TRAIL_FRAMES = 14

/** Draws the hands that SignOS sees over the picture. `ink`: fingertips leave a short trail, while a sentence is being read. */
export function HandTrace({ ink }: { ink: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const inking = useRef(ink)
  inking.current = ink

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let past: Point[][][] = []

    return onHands(({ hands }) => {
      const { clientWidth: w, clientHeight: h } = canvas
      const dpr = devicePixelRatio
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      const style = getComputedStyle(canvas)
      const [accent, light] = [style.getPropertyValue('--trace'), style.getPropertyValue('--trace-light')]
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const drawn = hands.map((hand) => hand.map((p) => ({ x: p.x * w, y: p.y * h })))
      past = inking.current && !calm() ? [...past, drawn].slice(-TRAIL_FRAMES) : []

      for (const hand of drawn) {
        // The same hand, frame by frame, back from now.
        const path = [hand]
        for (const frame of [...past].reverse().slice(1)) {
          const wrist = path[0]![0]!
          const same = frame.find((f) => Math.hypot(f[0]!.x - wrist.x, f[0]!.y - wrist.y) < w * 0.14)
          if (!same) break
          path.unshift(same)
        }
        for (const tip of TIPS) drawTrail(ctx, path.map((f) => f[tip]!), accent, w * 0.008)
        drawTrace(ctx, hand, light, accent, Math.max(1.5, w * 0.006))
      }
    })
  }, [])

  return <canvas ref={ref} className="hand-trace" aria-hidden="true" />
}
