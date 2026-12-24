import type { ReactNode } from 'react'

/** The full story, folded away until somebody wants it. */
export function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="more">
      <summary>{title}</summary>
      <div className="more-in">{children}</div>
    </details>
  )
}
