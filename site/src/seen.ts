import { useEffect, useState } from 'react'

/** True while the element is in the window. */
export function useSeen<T extends Element>(ref: React.RefObject<T | null>, threshold = 0.1): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  return seen
}
