import { describe, expect, it } from 'vitest'
import { ActionSchema } from '@shared/actions'

const lines = [
  ['open_app', 'app', 80],
  ['open_website', 'site', 100],
  ['web_search', 'query', 200],
  ['type_text', 'text', 500],
  ['switch_window', 'target', 80],
  ['close_window', 'target', 80],
  ['open_file', 'name', 120],
  ['draft_email', 'to', 120],
  ['draft_email', 'subject', 150]
] as const

describe('ActionSchema', () => {
  describe.each(lines)('%s.%s', (type, field, limit) => {
    const accepts = (value: string) => ActionSchema.safeParse({ type, [field]: value }).success

    it('accepts exactly the length limit', () => {
      expect(accepts('x'.repeat(limit))).toBe(true)
    })

    it('rejects one character over the limit', () => {
      expect(accepts('x'.repeat(limit + 1))).toBe(false)
    })

    it('rejects embedded C0, DEL and C1 controls', () => {
      for (let code = 0; code <= 159; code++) {
        if (code >= 32 && code < 127) continue
        expect(accepts('a' + String.fromCharCode(code) + 'b'), 'code ' + code).toBe(false)
      }
    })

    it('rejects embedded CRLF and Unicode line and paragraph separators', () => {
      for (const separator of ['\r\n', '\u2028', '\u2029']) {
        expect(accepts('a' + separator + 'b'), JSON.stringify(separator)).toBe(false)
      }
    })
  })

  it.each([
    ['leading tab', '\ttext'],
    ['trailing LF', 'text\n'],
    ['leading CRLF', '\r\ntext'],
    ['trailing line separator', 'text\u2028'],
    ['leading paragraph separator', '\u2029text']
  ])('rejects %s before type_text normalization', (_, text) => {
    expect(ActionSchema.safeParse({ type: 'type_text', text }).success).toBe(false)
  })

  it('allows a multiline email draft at the length limit', () => {
    expect(ActionSchema.safeParse({ type: 'draft_email', body: 'a\n' + 'b'.repeat(998) }).success).toBe(true)
  })

  it('rejects an oversized email body', () => {
    expect(ActionSchema.safeParse({ type: 'draft_email', body: 'x'.repeat(1001) }).success).toBe(false)
  })

  it.each(['__proto__', 'constructor', 'prototype'])('rejects an own JSON key named %s', (key) => {
    const input = JSON.parse('{"type":"undo","' + key + '":{"needsYes":false}}')
    expect(ActionSchema.safeParse(input).success).toBe(false)
  })

  it.each([
    { type: 'close_window', needsYes: false },
    { type: 'draft_email', send: true },
    { type: 'open_app', app: 'cmd.exe', args: ['/c', 'echo test'] },
    { type: 'open_file', name: 'notes.txt', command: 'echo test' },
    { type: 'press_key', key: 'enter', then: { type: 'undo' } }
  ])('rejects extra keys on $type', (input) => {
    expect(ActionSchema.safeParse(input).success).toBe(false)
  })

  it.each([
    { type: 'unknown' },
    { type: 'send_email' },
    { type: 'run_command', command: 'echo test' },
    { type: 'shell', script: 'echo test' },
    { type: 'exec', executable: 'cmd.exe' },
    { type: 'press_key', key: 'Win+R' },
    { type: 'open_app', app: 'cmd.exe /c echo test' },
    { type: 'open_app', app: 'powershell.exe -Command Get-Date' }
  ])('rejects unsupported or command-line actions %j', (input) => {
    expect(ActionSchema.safeParse(input).success).toBe(false)
  })
})
