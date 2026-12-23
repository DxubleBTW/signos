/**
 * Decides when a sentence starts and stops, for hands-free use.
 * Sign-Speak's activity events lead. The hand tracking on this PC ends a sentence that Sign-Speak does not end,
 * because recognition is billed until it stops. Without hand tracking the events and the time limit still work.
 * Sign-Speak can run seconds behind the camera. Then the hands count that much later, or the end would be cut off.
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
  /** A test clip starts. */
  begin(now: number): void
  /** The sentence is known to be over, for example because the test clip ended. */
  end(now: number): void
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
/** Sign-Speak normally notices signing within this time. Later than this, its video runs late. */
const PROMPT_MS = 2000
/** What noticing takes when the video is on time. */
const NOTICE_MS = 1000
const MOST_LATE_MS = 10_000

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
  /** How far Sign-Speak is behind the camera. */
  let late = 0
  /** The frames of the last seconds, and the first one that Sign-Speak has not reached yet. */
  let frames: { hands: Hands; at: number }[] = []
  let next = 0
  /** The last stretch of movement in front of the camera, whether Sign-Speak has reached it or not. */
  let movedFrom: number | null = null
  let movedAt = 0
  /** When Sign-Speak will have seen the known end of the sentence. */
  let endsAt: number | null = null
  /** The time limit ended the last sentence. The next one needs a rest first, or signing without a pause would never stop. */
  let needsRest = false
  let idleFrom: number | null = null
  let clipFrom: number | null = null
  /** The clip ended before Sign-Speak noticed the signing in it. */
  let clipTo: number | null = null

  function start(now: number): void {
    since = now
    // The longest it can be behind: it noticed the very start of the clip only now.
    endsAt = clipTo === null || clipFrom === null || now - clipTo > MOST_LATE_MS ? null : clipTo + Math.max(late, now - clipFrom)
    clipTo = null
    needsRest = false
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

  function see({ seen, motion }: Hands, now: number): void {
    const moving = seen > 0 && motion > STILL
    if (now - lastMoved > SHORT_REST_MS) {
      signingFrom = null
      needsRest = false
    }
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
    if (since === null && reported && !needsRest && movingFrom !== null && now - movingFrom >= MOVING_AGAIN_MS) start(now)
  }
  /** Shows every frame that Sign-Speak should have reached by now. */
  function catchUp(now: number): void {
    for (; next < frames.length && frames[next]!.at + late <= now; next++) see(frames[next]!.hands, frames[next]!.at + late)
  }
  function measure(now: number): void {
    // Movement that ended longer ago than Sign-Speak can be late was something else.
    const waited = movedFrom === null || now - movedAt > MOST_LATE_MS ? 0 : now - movedFrom
    late = waited > PROMPT_MS ? Math.min(waited - NOTICE_MS, MOST_LATE_MS) : 0
    next = frames.findIndex((f) => f.at + late > now)
    if (next < 0) next = frames.length
  }

  return {
    activity(signing, now) {
      if (signing === reported) return
      reported = signing
      if (!signing) idleFrom = now
      else if (since === null) {
        // A blink of "idle" while the hands go on is not a rest.
        if (idleFrom !== null && now - idleFrom > SHORT_REST_MS) needsRest = false
        if (needsRest) return
        measure(now)
        start(now)
      }
      if (signing) idleSince = null
      else if (since !== null) {
        if (tracked && now - lastMoved < RESTING_MS) idleSince = now
        else stop()
      }
    },
    hands(hands, now) {
      if (hands.seen > 0 && hands.motion > STILL) {
        if (movedFrom === null || now - movedAt > SHORT_REST_MS) movedFrom = now
        movedAt = now
      }
      const old = frames.findIndex((f) => now - f.at <= MOST_LATE_MS)
      if (old > 0) {
        frames = frames.slice(old)
        next = Math.max(0, next - old)
      }
      frames.push({ hands, at: now })
      catchUp(now)
    },
    begin(now) {
      clipFrom = now
      clipTo = null
    },
    end(now) {
      if (since === null) {
        clipTo = now
        return
      }
      // Sign-Speak still has to see the end of it.
      if (late === 0) stop()
      else endsAt = now + late
    },
    tick(now) {
      catchUp(now)
      if (since === null) return
      const handsDone = tracked && (now - lastSeen >= HANDS_DOWN_MS || now - lastMoved >= HANDS_HELD_MS)
      const reallyIdle = idleSince !== null && (now - lastMoved >= RESTING_MS || now - idleSince >= IDLE_DOUBT_MS)
      const tooLong = now - since >= LONGEST_MS
      if (tooLong) needsRest = tracked
      if (handsDone || reallyIdle || tooLong || (endsAt !== null && now >= endsAt)) stop()
    }
  }
}
