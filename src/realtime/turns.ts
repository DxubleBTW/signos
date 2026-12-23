/**
 * Decides when a sentence starts and stops, for hands-free use.
 * Sign-Speak's activity events lead. The hand tracking on this PC ends a sentence that Sign-Speak does not end,
 * because recognition is billed until it stops. Without hand tracking the events and the time limit still work.
 */

export interface Hands {
  /** How many hands are in view. */
  seen: number
  /** Speed of the fastest hand, in hand lengths per second. */
  motion: number
}

export interface Turns {
  activity(signing: boolean, now: number): void
  hands(hands: Hands, now: number): void
  tick(now: number): void
  /** The sentence is known to be over, for example because the test clip ended. */
  end(): void
}

/** Slower than this is a held sign or a resting hand. */
export const STILL = 0.7
const HANDS_DOWN_MS = 800
/** Signers hold a sign while they think, so a raised hand gets more time. */
const HANDS_HELD_MS = 1300
const MOVING_AGAIN_MS = 250
/** Sign-Speak sometimes loses a signer for a moment. While the hands move, wait this long before believing it. */
const IDLE_DOUBT_MS = 1200
const RESTING_MS = 350
/** Movement with a shorter rest than this in it is one stretch of signing. */
const SHORT_REST_MS = 700
const LONGEST_MS = 25_000

export function createTurns(on: { start(missedMs: number | null): void; stop(): void }): Turns {
  let reported = false
  let since: number | null = null
  /** Hands were found at least once in this sentence, so their absence means something. */
  let tracked = false
  let lastSeen = 0
  let lastMoved = 0
  let movingFrom: number | null = null
  let signingFrom: number | null = null
  let idleSince: number | null = null

  function start(now: number): void {
    since = now
    tracked = false
    lastSeen = now
    lastMoved = now
    // Sign-Speak notices signing late. The hands show when it really began.
    on.start(signingFrom === null ? null : now - signingFrom)
  }
  function stop(): void {
    since = null
    signingFrom = null
    idleSince = null
    movingFrom = null
    on.stop()
  }

  return {
    activity(signing, now) {
      if (signing === reported) return
      reported = signing
      if (signing && since === null) start(now)
      if (signing) idleSince = null
      else if (since !== null) {
        if (tracked && now - lastMoved < RESTING_MS) idleSince = now
        else stop()
      }
    },
    hands({ seen, motion }, now) {
      const moving = seen > 0 && motion > STILL
      if (now - lastMoved > SHORT_REST_MS) signingFrom = null
      if (seen > 0) {
        lastSeen = now
        tracked = true
      }
      if (moving) {
        lastMoved = now
        movingFrom ??= now
        signingFrom ??= now
      } else movingFrom = null
      // Sign-Speak reports "signing" once. If it never reported the end, the next sentence starts here.
      if (since === null && reported && movingFrom !== null && now - movingFrom >= MOVING_AGAIN_MS) start(now)
    },
    end() {
      if (since !== null) stop()
    },
    tick(now) {
      if (since === null) return
      const handsDone = tracked && (now - lastSeen >= HANDS_DOWN_MS || now - lastMoved >= HANDS_HELD_MS)
      const reallyIdle = idleSince !== null && (now - lastMoved >= RESTING_MS || now - idleSince >= IDLE_DOUBT_MS)
      if (handsDone || reallyIdle || now - since >= LONGEST_MS) stop()
    }
  }
}
