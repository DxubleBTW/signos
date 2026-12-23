import { useEffect } from 'react'

/** Tells a button where the pointer came in, so its color can spread from there. */
export function useInk(): void {
  useEffect(() => {
    const mark = (e: PointerEvent) => {
      const button = (e.target as Element | null)?.closest?.('button')
      if (!button || (e.relatedTarget instanceof Node && button.contains(e.relatedTarget))) return
      const box = button.getBoundingClientRect()
      button.style.setProperty('--px', `${e.clientX - box.left}px`)
      button.style.setProperty('--py', `${e.clientY - box.top}px`)
    }
    document.addEventListener('pointerover', mark)
    document.addEventListener('pointerout', mark)
    return () => {
      document.removeEventListener('pointerover', mark)
      document.removeEventListener('pointerout', mark)
    }
  }, [])
}
