import { plain } from './text'

const YES = new Set([
  'yes', 'yes please', 'yes do it', 'yes thank you', 'yeah', 'yep', 'yup', 'ok', 'okay', 'do it', 'correct', 'right',
  'thats right', 'that is right', 'sure', 'confirm', 'go ahead', 'yes go ahead', 'yes correct', 'yes yes'
])
const NO = new Set([
  'no', 'no thanks', 'no thank you', 'nope', 'cancel', 'cancel it', 'cancel that', 'stop', 'stop it', 'dont', 'do not', 'dont do it',
  'do not do it', 'no dont', 'no dont do it', 'wrong', 'thats wrong', 'that is wrong', 'not that', 'never mind', 'nevermind',
  'no cancel', 'no no', 'no stop', 'no wrong'
])

/** Reads a whole sentence as yes or no. Anything longer or different is null. */
export function readAnswer(sentence: string): boolean | null {
  // "Yes?" is a question back, not an answer.
  if (sentence.includes('?')) return null
  const words = plain(sentence)
  if (YES.has(words)) return true
  if (NO.has(words)) return false
  return null
}
