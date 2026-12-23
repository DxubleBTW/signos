import { useLayoutEffect, type RefObject } from 'react'
import { calm } from '../common/hooks'

const MOVE_MS = 260

/**
 * Tells the main process how tall the card is, because only the card takes clicks, and lets the card's
 * background glide to its new height. The words never wait for that.
 */
export function useCard(card: RefObject<HTMLElement | null>, back: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    let old = 0
    let later = 0
    const observer = new ResizeObserver(() => {
      const height = card.current!.offsetHeight
      if (height === old) return
      clearTimeout(later)
      // A card that shrinks gives up its space when it has stopped moving.
      if (height > old || calm()) void window.signos.setCardHeight(height)
      else later = window.setTimeout(() => void window.signos.setCardHeight(height), MOVE_MS)
      if (old && !calm()) back.current!.animate([{ top: `${height - old}px` }, { top: '0px' }], { duration: MOVE_MS, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' })
      old = height
    })
    observer.observe(card.current!)
    return () => {
      observer.disconnect()
      clearTimeout(later)
    }
  }, [])
}
