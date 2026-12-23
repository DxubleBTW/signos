import { describe, expect, it } from 'vitest'
import { siteUrl } from '@engine/sites'
import { bestMatch } from '@engine/match'

describe('siteUrl', () => {
  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'file:///C:/notes.txt',
    'data:text/plain,hello', 'http://alice:secret@example.com',
    'https://alice@example.com', 'example.com@other.org',
    '127.0.0.1', '192.168.1.1', '8.8.8.8', '127.1', '2130706433',
    '0x7f000001', '[::1]', 'https://[::1]', 'localhost', 'LOCALHOST.',
    'app.localhost', 'localhost:8080', 'example.org:443', 'https://example.org:443',
    'example.org:8080', 'g\u043eogle.com', 'example\u3002org', 'ｅxample.org',
    'example.org/path', 'example.org?next=other.org', 'example.org#name',
    'example.org\n.other.org', 'example.org\\@other.org', ''
  ])('refuses %j', (input) => {
    expect(siteUrl(input)).toBeNull()
  })

  it.each(['example.org', 'docs.example.org'])('uses HTTPS for the plain domain %s', (domain) => {
    expect(new URL(siteUrl(domain)!).href).toBe('https://' + domain + '/')
  })

  it('only allows the HTTPS site if YouTube is a known name', () => {
    const resolved = siteUrl('YouTube')
    if (resolved === null) return
    const url = new URL(resolved)
    expect(url.protocol).toBe('https:')
    expect(url.hostname).toMatch(/^(www\.)?youtube\.com$/)
  })

  it('refuses plain http', () => expect(siteUrl('http://example.com')).toBeNull())
  // Decided: the short list in src/engine/sites.ts.
})

describe('bestMatch', () => {
  const name = (item: { title: string }) => item.title

  it.each([
    ['Report', 'Report 1', 'Report 2'],
    ['Notes', 'Notes A', 'Notes B'],
    ['Budget.pdf', 'Budget.pdf', 'Budget.pdf']
  ])('refuses an ambiguous "%s" in either order', (query, a, b) => {
    const items = [{ title: a }, { title: b }]
    expect(bestMatch(query, items, name)).toBeNull()
    expect(bestMatch(query, items.reverse(), name)).toBeNull()
  })

  it('does not choose an unrelated item just because it is the only candidate', () => {
    expect(bestMatch('Calculator', [{ title: 'Zoom' }], name)).toBeNull()
  })

  it('returns null when no candidates exist', () => {
    expect(bestMatch('Calculator', [], name)).toBeNull()
  })

  it('returns the original object for an unambiguous exact name', () => {
    const item = { title: 'Calendar' }
    expect(bestMatch('Calendar', [{ title: 'Zoom' }, item], name)).toBe(item)
  })
})
