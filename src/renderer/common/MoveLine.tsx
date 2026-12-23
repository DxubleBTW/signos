import { useEffect, useRef } from 'react'
import { onHands } from '@realtime/hands'
import type { Point } from '@realtime/motion'
import { drawTrail } from '../lib/hand'
import { calm } from './hooks'
import { Icon } from './Icon'

const FRAMES = 22
const INDEX_TIP = 8

/** Draws the path of the signing hand, as it moves. It shows that SignOS follows, before the first words arrive. */
export function MoveLine({ mirrored }: { mirrored: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    let path: Point[] = []
    return onHands(({ hands }) => {
      const { clientWidth: w, clientHeight: h } = canvas
      canvas.width = Math.round(w * devicePixelRatio)
      canvas.height = Math.round(h * devicePixelRatio)
      ctx.scale(devicePixelRatio, devicePixelRatio)
      const last = path.at(-1)
      // The hand that was followed, or else the one that is higher up.
      const tips = hands.map((hand) => hand[INDEX_TIP]!).sort((a, b) => (last ? Math.hypot(a.x - last.x, a.y - last.y) - Math.hypot(b.x - last.x, b.y - last.y) : a.y - b.y))
      path = tips[0] ? [...path, tips[0]].slice(-FRAMES) : path.slice(1)
      if (!path.length) return
      // Fits the path to the space, but does not blow up a hand that is still.
      const xs = path.map((p) => p.x)
      const ys = path.map((p) => p.y)
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      const k = Math.min((w - 10) / Math.max(right - left, 0.12), (h - 10) / Math.max(bottom - top, 0.12))
      const points = path.map((p) => ({ x: w / 2 + (p.x - (left + right) / 2) * k * (mirrored ? -1 : 1), y: h / 2 + (p.y - (top + bottom) / 2) * k }))
      const color = getComputedStyle(canvas).getPropertyValue('--trace')
      drawTrail(ctx, points, color, 5)
      const tip = points.at(-1)!
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(tip.x, tip.y, 3.5, 0, 7)
      ctx.fill()
    })
  }, [mirrored])
  return calm() ? <Icon name="hand" /> : <canvas ref={ref} className="move-line" aria-hidden="true" />
}
