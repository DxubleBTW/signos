import { describe, expect, it } from 'vitest'
import { readAnswer } from '@engine/answers'

describe('whole-sentence answers', () => {
  it.each(['yes', ' YES! ', 'Yes.'])('accepts %j as confirmation', (sentence) => {
    expect(readAnswer(sentence)).toBe(true)
  })

  it.each(['no', ' NO! ', 'No.'])('accepts %j as cancellation', (sentence) => {
    expect(readAnswer(sentence)).toBe(false)
  })

  it.each([
    'yes but not that one', 'no problem', 'I know', 'yesterday', 'nobody',
    'yes or no', 'no, yes', 'yes. open Chrome', 'yes\nno', 'not yes',
    'she said yes', 'I said no', 'did he say yes?', 'say no', '', '  ', '?!'
  ])('does not count %j as an answer', (sentence) => {
    expect(readAnswer(sentence)).toBeNull()
  })

  it('does not count "yes?" as an answer', () => expect(readAnswer('yes?')).toBeNull())
})
