import { useEffect, useRef, useState } from 'react'
import { fit, traceText } from '../thread/shape'
import { LOOP } from '../thread/yours'

/** A word with the hand line drawn around it. Point at it, and the line is drawn again. */
export function Ringed({ children }: { children: string }) {
  const word = useRef<HTMLSpanElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const watch = new ResizeObserver(() => setSize({ w: word.current!.offsetWidth, h: word.current!.offsetHeight }))
    watch.observe(word.current!)
    return () => watch.disconnect()
  }, [])
  const d = size && traceText(fit(LOOP, { x: -size.w * 0.07, y: size.h * 0.1, w: size.w * 1.14, h: size.h * 1.08 }))
  return (
    <span ref={word} className="ringed" onPointerEnter={() => setTurn(turn + 1)}>
      {children}
      {d && (
        <svg key={turn} aria-hidden="true">
          <path className="ring-edge" pathLength="1" d={d} />
          <path pathLength="1" d={d} />
        </svg>
      )}
    </span>
  )
}
