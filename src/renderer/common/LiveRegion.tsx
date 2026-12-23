/**
 * One polite live region. It only speaks when `text` changes, so callers decide what is worth saying.
 * Never pass partial words here.
 */
export function LiveRegion({ text }: { text: string }) {
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {text}
    </div>
  )
}
