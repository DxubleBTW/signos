import { useEffect } from 'react'

/** Tells the button under the mouse where the mouse is, so its shine can follow. */
export function useInk(): void {
  useEffect(() => {
    const mark = (e: PointerEvent) => {
      const button = (e.target as Element | null)?.closest?.('button')
      if (!button) return
      const box = button.getBoundingClientRect()
      button.style.setProperty('--px', `${Math.round(e.clientX - box.left)}px`)
      button.style.setProperty('--py', `${Math.round(e.clientY - box.top)}px`)
    }
    document.addEventListener('pointermove', mark, { passive: true })
    return () => document.removeEventListener('pointermove', mark)
  }, [])
}
