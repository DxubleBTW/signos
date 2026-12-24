import { useEffect, useRef, useState } from 'react'
import { useMotion } from '../motion'
import { clamp, ease, mix, onFrame } from '../thread/frame'
import { color, drawLine, FRAMES, handAt, sharpen, TIP_PATH } from '../thread/hand'
import { trace } from '../thread/shape'
import { Scene, useSeen, Words } from '../thread/World'

/** The avatar signs "close notepad". The orange handle on the ribbon moves her through the sentence, and the words light up as they are signed. */

/** The picture shows this part of the clip. The strip below it is the burned-in label, which is written out here instead. */
const SHOWN = 510 / 720
/** The picture each word starts at. */
const WORDS = [
  ['close', 6],
  ['Notepad', 24]
] as const

/** The handle stays on the straight part of the ribbon. */
const ends = (w: number): [number, number] => [clamp(innerWidth * 0.062, 30, 104) * 1.1, w - 34]

export function Sign() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const seen = useSeen(canvas, 0.05)
  const motion = useMotion()
  const [picture, setPicture] = useState(30)
  const [ready, setReady] = useState(false)
  /** Where the visitor wants the clip. Null while it plays by itself. */
  const wish = useRef<number | null>(null)
  const frames = useRef<ImageBitmap[]>([])

  // Loaded while the first screen is quiet, and unpacked away from the main thread, so the way here stays smooth.
  const [wanted, setWanted] = useState(false)
  useEffect(() => {
    if (seen) return setWanted(true)
    if (!motion) return
    const t = setTimeout(() => setWanted(true), 900)
    return () => clearTimeout(t)
  }, [seen, motion])
  useEffect(() => {
    if (!wanted || !__HAS_CLIPS__) return
    let open = true
    const wide = Math.min(720, Math.round(canvas.current!.clientWidth * Math.min(devicePixelRatio, 2)))
    const load = async (i: number) => createImageBitmap(await (await fetch(`/media/frames/${String(i + 1).padStart(2, '0')}.webp`)).blob(), { resizeWidth: wide, resizeQuality: 'medium' })
    void (async () => {
      const list: ImageBitmap[] = []
      for (let i = 0; i < FRAMES && open; i += 6) list.push(...(await Promise.all(Array.from({ length: Math.min(6, FRAMES - i) }, (_, j) => load(i + j)))))
      if (!open) return list.forEach((b) => b.close())
      frames.current = list
      setReady(true)
    })().catch(() => undefined)
    return () => {
      open = false
      frames.current.forEach((b) => b.close())
      frames.current = []
    }
  }, [wanted])

  useEffect(() => {
    if (!seen) return
    const paper = canvas.current!
    const ctx = paper.getContext('2d')!
    let { w, h } = sharpen(paper)
    let at = 30
    let shown = -1
    let clock = 30
    const draw = (dt: number) => {
      if (wish.current === null) {
        if (motion) clock = (clock + dt * 20 * 0.75) % (FRAMES + 14)
        at = Math.min(FRAMES - 1, clock)
      } else at = motion ? ease(at, wish.current, 0.05, dt) : wish.current
      const i = Math.round(at)
      if (i !== shown) setPicture(i)
      if (Math.abs(at - shown) < 0.02) return
      shown = i === at ? i : at
      ctx.clearRect(0, 0, w, h)
      const image = frames.current[i]
      if (image) ctx.drawImage(image, 0, 0, w, h)
      const past = TIP_PATH.slice(Math.max(0, i - 15), i + 1).map((p) => ({ x: p.x * w, y: p.y * w }))
      if (past.length > 2) drawLine(ctx, () => (ctx.beginPath(), trace(ctx, past)), clamp(w * 0.011, 4, 9), color('trace'), color('ground'))
      ctx.fillStyle = color('trace')
      for (const side of ['right', 'left'] as const)
        for (const p of handAt(side, at) ?? []) {
          ctx.beginPath()
          ctx.arc(p.x * w, p.y * w, clamp(w * 0.0055, 2, 4.5), 0, 7)
          ctx.fill()
        }
      if (knob.current) knob.current.style.transform = `translateX(${mix(...ends(w), at / (FRAMES - 1))}px)`
    }
    const watch = new ResizeObserver(() => {
      ;({ w, h } = sharpen(paper))
      shown = -1
      draw(0)
    })
    watch.observe(paper)
    const end = onFrame((_, dt) => draw(dt))
    return () => {
      end()
      watch.disconnect()
    }
  }, [seen, motion, ready])

  const to = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    const [from, to] = ends(r.width)
    wish.current = clamp((e.clientX - r.left - from) / (to - from)) * (FRAMES - 1)
  }
  const now = WORDS.findLast(([, from]) => picture >= from)?.[0] ?? ''
  return (
    <Scene id="sign" title="sign-title">
      <h2 id="sign-title" className="huge sign-title">
        <Words>Sign to your webcam.</Words>
      </h2>
      <div
        className="avatar"
        data-anchor="avatar"
        style={{ aspectRatio: `1 / ${SHOWN}` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          to(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) to(e)
        }}
      >
        {__HAS_CLIPS__ && !ready && <img className="fill avatar-still" src="/media/frames/31.webp" alt="" loading="lazy" />}
        <canvas ref={canvas} className="fill" role="img" aria-label="A synthetic avatar signs “close notepad”. Orange points mark the hands." />
        <div className="rail-knob">
          <div
            ref={knob}
            className="knob"
            role="slider"
            tabIndex={0}
            aria-label="Move through the sign"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((picture / (FRAMES - 1)) * 100)}
            aria-valuetext={now ? `The word is ${now}` : 'Before the first word'}
            onKeyDown={(e) => {
              const step = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2, PageUp: 10, PageDown: -10, Home: -99, End: 99 }[e.key]
              if (!step) return
              e.preventDefault()
              wish.current = clamp((wish.current ?? picture) + step, 0, FRAMES - 1)
            }}
          >
            <span className="knob-dot" />
          </div>
        </div>
        <p className="label">Synthetic avatar clip</p>
      </div>
      <p className="said" aria-hidden="true">
        {WORDS.map(([word, from]) => (
          <span key={word} data-on={picture >= from || undefined}>
            {word}
          </span>
        ))}
      </p>
    </Scene>
  )
}
