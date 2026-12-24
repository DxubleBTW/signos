import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Bar } from '../../src/desktop/Bar'

it('a question with no thumb held shows no stray number', () => {
  const html = renderToStaticMarkup(createElement(Bar, { clip: null, view: { kind: 'question', words: 'a', question: 'B?', warnings: [], left: null, sure: false, yes: 'Yes', held: 0 } }))
  expect(html).not.toMatch(/>0</)
})
