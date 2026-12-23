/** A word whose letters hop in one by one each time it changes. Screen readers get the plain word. */
export function Pop({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span key={text} className="pop" aria-hidden="true">
        {[...text].map((c, i) => (
          <span key={i} style={{ animationDelay: `${i * 26}ms` }}>
            {c === ' ' ? '\u00a0' : c}
          </span>
        ))}
      </span>
    </>
  )
}
