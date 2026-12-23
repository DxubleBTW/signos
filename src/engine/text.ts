/** Longest sentence the rules look at. Longer input is not a command. */
export const MAX_SENTENCE = 700

/** Straight quotes and single spaces. Keeps case and punctuation. */
export function tidy(sentence: string): string {
  return sentence
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Lower case words only, for comparing whole phrases. */
export function plain(sentence: string): string {
  return tidy(sentence)
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export const dropEndMarks = (s: string): string => s.replace(/[\s.!?,;:]+$/, '')
