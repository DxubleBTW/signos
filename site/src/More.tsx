import type { ReactNode } from 'react'

/** A short list under its own title. */
export function Topic({ title, level: Title = 'h3', children }: { title: string; level?: 'h2' | 'h3'; children: ReactNode }) {
  return (
    <div>
      <Title>{title}</Title>
      <ul>{children}</ul>
    </div>
  )
}

/** The full story, folded away until somebody wants it. */
export function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="more">
      <summary>{title}</summary>
      <div className="more-in">{children}</div>
    </details>
  )
}
