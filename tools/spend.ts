/** Prints today's Sign-Speak use in dollars. Run: npx tsx --env-file=.env tools/spend.ts */
interface Row {
  credits: number
  input_seconds: number
  model: string | null
  line: string | null
}

const midnight = Math.floor(Date.now() / 86_400_000) * 86_400
const res = await fetch(`https://api.sign-speak.com/v1/usage?start_time=${midnight}&bucket=day`, {
  headers: { authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}` }
})
const report = (await res.json()) as { data?: Row[] }
const rows = report.data ?? []
for (const d of rows) console.log(`$${(d.credits / 4).toFixed(3)}`, `${d.input_seconds.toFixed(0)} s`, d.model ?? '', d.line ?? '')
console.log(report.data ? `total $${(rows.reduce((sum, d) => sum + d.credits, 0) / 4).toFixed(2)}` : JSON.stringify(report))

export {}
