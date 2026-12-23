import { expect, it, vi } from 'vitest'
import { createTurns } from './realtime/turns'
import { interpretWithRules } from './engine/rules'

it.each(['Look for my keys under the couch.', 'Write an email, will you?'])('rejects conversation: %s', sentence => {
  expect(interpretWithRules(sentence)?.kind).not.toBe('action')
})

it('still reads a body that ends in a question', () => {
  expect(interpretWithRules('Email Sam saying I can help, can you?')).toMatchObject({ kind: 'action', action: { type: 'draft_email', to: 'Sam' } })
})

it('does not infer lag from a long finished fidget and ignore the clip end', () => {
  const stop = vi.fn()
  const t = createTurns({ start: vi.fn(), stop })
  t.hands({ seen: 1, motion: 2 }, 0)
  t.hands({ seen: 0, motion: 0 }, 100)
  t.activity(true, 60000)
  t.end(60000)
  t.tick(71000)
  expect(stop).toHaveBeenCalledOnce()
})

it('does not restart continuous signing at the time limit', () => {
  const start = vi.fn()
  const t = createTurns({ start, stop: vi.fn() })
  t.activity(true, 0)
  for (let ms = 0; ms <= 36000; ms += 100) {
    t.hands({ seen: 1, motion: 2 }, ms)
    t.tick(ms)
  }
  expect(start).toHaveBeenCalledOnce()
})
