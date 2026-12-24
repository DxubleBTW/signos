import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createKnown, readExamples, writeExamples } from '@engine/examples'

function load(file: string) {
  try {
    return readExamples(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    return []
  }
}

/**
 * How the user signs the sentences they taught, as points of the hands. It is kept on this PC and never sent.
 * `starters` is a file with examples that come with SignOS.
 */
export function createExamples(dir: string, starters: string) {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'signs.json')
  return createKnown({
    builtIn: load(starters),
    mine: load(file),
    save(mine) {
      if (!mine.length) return rmSync(file, { force: true })
      writeFileSync(`${file}.new`, JSON.stringify(writeExamples(mine)))
      renameSync(`${file}.new`, file)
    }
  })
}
export type Examples = ReturnType<typeof createExamples>
