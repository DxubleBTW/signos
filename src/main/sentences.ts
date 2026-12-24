import type { HandPoints } from '@shared/media'
import type { TargetWindow } from './controller'

/** One signed sentence, from its first sign until its final words arrive. */
export interface Sentence {
  /** The offer that was on screen when it began. Null when there was none. */
  readonly offer: number | null
  /** The window that was in use when it began. */
  readonly target: TargetWindow | null
  /** How the hands moved in it. Null when the tracker did not see them. */
  hands: HandPoints[] | null
  /** Signed by a generated clip, so it says nothing about how the user signs. */
  readonly synthetic: boolean
  /** The user answered or typed in the meantime, so its words do not count any more. */
  dropped: boolean
  /** Its words may belong to an older sentence that was about another question, so they must not answer this one. */
  unsure: boolean
}
interface Entry extends Sentence {
  item: string | null
  stoppedAt: number | null
  /** When its first words came. */
  heardAt: number
  /** Its recording was handed over, so the words come from the server. */
  recorded: boolean
  /** Its words may be those of the sentence before or after it, so its moves must not go with them. */
  mixed: boolean
  timer?: NodeJS.Timeout
}

/** Final words take about 1.5 seconds. After this long they are not coming. */
const FINAL_LIMIT_MS = 10_000
/** The first words of a sentence can arrive this long after it stopped, but not later. */
const LATE_WORDS_MS = 1000
/** For this long after a sentence stopped, words could still be its own. The slowest we measured took 5.1 seconds. */
const DOUBT_MS = 30_000
/** Words that keep changing for this long while the user signs come from what they sign now, because that stops at `slr.stop`. */
const PROOF_MS = 250

/**
 * Keeps track of which words belong to which sentence.
 * Sign-Speak sends no event that ties `slr.start` to the words, and nothing says that every start gets final words.
 * So a sentence is known by the item of its words. When two could fit, it is the older one: that can ignore an answer, but never move it to a later question.
 */
export function createSentences(onLost: (s: Sentence) => void) {
  let list: Entry[] = []
  /** Items of sentences that were given up. `null` stands for one whose item was never seen. */
  let lost = new Set<string | null>()
  /** Sentences whose words may still come, oldest first, even if they were given up. Each new item settles the oldest one. */
  let expected: Entry[] = []

  function remove(s: Entry): void {
    clearTimeout(s.timer)
    list = list.filter((x) => x !== s)
  }
  function giveUp(s: Entry): void {
    lost.add(s.item)
    remove(s)
  }
  /** Ties words to a sentence, and notes whether they could be the late words of an older question. */
  function claim(s: Entry, item: string, others: Entry[]): void {
    if (others.some((x) => x !== s)) {
      s.mixed = true
      s.hands = null
    }
    expected = expected.filter((x) => x === s || x.stoppedAt === null || Date.now() - x.stoppedAt < DOUBT_MS)
    s.unsure = expected.some((x) => x.offer !== s.offer)
    expected.shift()
    s.item = item
    s.heardAt = Date.now()
  }
  /** These words are certainly its own. Words arrive in order, so nothing older will get any. */
  function prove(s: Entry): void {
    s.unsure = false
    const later = list.slice(list.indexOf(s) + 1)
    expected = expected.filter((x) => later.includes(x))
  }
  /** Words arrive in order, so whatever is older than `s` will not get any. */
  function close(s: Sentence): void {
    const at = list.findIndex((x) => x === s)
    for (const old of list.slice(0, Math.max(0, at))) {
      old.dropped = true
      giveUp(old)
    }
    if (at >= 0) remove(s as Entry)
  }
  function stop(hands: HandPoints[] | null = null): void {
    const s = list.at(-1)
    if (!s || s.stoppedAt !== null) return
    s.hands = s.mixed ? null : hands
    s.stoppedAt = Date.now()
    s.timer = setTimeout(() => {
      giveUp(s)
      onLost(s)
    }, FINAL_LIMIT_MS)
  }
  const known = (item: string) => list.find((s) => s.item === item)

  return {
    start(offer: number | null, target: TargetWindow | null, synthetic = false): Sentence {
      stop()
      const s: Entry = { offer, target, hands: null, synthetic, mixed: false, dropped: false, unsure: false, item: null, heardAt: 0, stoppedAt: null, recorded: false }
      list.push(s)
      expected.push(s)
      return s
    },
    stop,
    /** Whose words these are, while they still change. */
    heard(item: string): Sentence | null {
      const free = list.filter((s) => s.item === null)
      const s = known(item) ?? (lost.has(item) ? undefined : (free.find((x) => x.stoppedAt === null || Date.now() - x.stoppedAt < LATE_WORDS_MS) ?? free[0]))
      if (s && s.item === null) claim(s, item, free)
      else if (s && s.stoppedAt === null && Date.now() - s.heardAt >= PROOF_MS) prove(s)
      return s ?? null
    },
    /** Whose final words these are. That sentence is over then. */
    finish(item: string): Sentence | null {
      const free = list.filter((s) => s.item === null)
      const s = known(item) ?? (lost.has(item) ? undefined : (free.find((x) => x.stoppedAt !== null) ?? (lost.has(null) ? undefined : free[0])))
      if (s?.item === null) claim(s, item, free.filter((x) => x.stoppedAt !== null))
      if (s) close(s)
      // The same final words again would answer the next question.
      lost.add(item)
      return s ?? null
    },
    /** Whose recording this is. Recordings are handed over in order. */
    recorded(): Sentence | null {
      const s = list.find((x) => x.stoppedAt !== null && !x.recorded)
      if (!s) return null
      s.recorded = true
      clearTimeout(s.timer)
      return s
    },
    close,
    /** Sign-Speak refused to start the newest sentence. */
    refuse(): Sentence | null {
      const s = list.at(-1)
      if (s) remove(s)
      expected = expected.filter((x) => x !== s)
      return s ?? null
    },
    /** The recorder broke, while the user signed or while it wrote the file. */
    recordingFailed(): Sentence | null {
      const s = list.find((x) => x.stoppedAt !== null && !x.recorded) ?? list.find((x) => x.stoppedAt === null)
      if (s) remove(s)
      return s ?? null
    },
    newest: (): Sentence | null => list.at(-1) ?? null,
    /** True while the user signs something that still counts. */
    signing: () => list.some((s) => s.stoppedAt === null && !s.dropped),
    /** True while the user signs anything, even something that does not count any more. */
    handsBusy: () => list.some((s) => s.stoppedAt === null),
    drop(): void {
      for (const s of list) s.dropped = true
    },
    clear(): void {
      for (const s of list) {
        s.dropped = true
        clearTimeout(s.timer)
      }
      list = []
      lost = new Set()
      expected = []
    }
  }
}
