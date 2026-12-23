/** "10:42 AM" for today, "Yesterday, 4:05 PM", otherwise "Dec 20, 4:05 PM". */
export function formatWhen(at: number, now: number, locale?: string): string {
  const d = new Date(at)
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  const startOf = (t: number) => {
    const x = new Date(t)
    x.setHours(0, 0, 0, 0)
    return x.getTime()
  }
  const days = Math.round((startOf(now) - startOf(at)) / 86_400_000)
  if (days === 0) return `Today, ${time}`
  if (days === 1) return `Yesterday, ${time}`
  const date = d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
  return `${date}, ${time}`
}
