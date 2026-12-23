import { describe, expect, it } from 'vitest'
import type { Point } from './motion'
import { createHold, thumb } from './thumb'

const read = (n: number[]): Point[] => Array.from({ length: 21 }, (_, i) => ({ x: n[i * 2]!, y: n[i * 2 + 1]! }))

/** Points that MediaPipe publishes for its own test photos of real hands (Apache 2.0). */
const PHOTOS = {
  thumb_up: read([0.601, 0.671, 0.597, 0.537, 0.541, 0.413, 0.470, 0.326, 0.446, 0.251, 0.383, 0.471, 0.317, 0.467, 0.416, 0.510, 0.452, 0.519, 0.369, 0.550, 0.320, 0.556, 0.434, 0.583, 0.443, 0.564, 0.369, 0.619, 0.323, 0.628, 0.423, 0.643, 0.437, 0.622, 0.369, 0.682, 0.337, 0.699, 0.402, 0.699, 0.418, 0.688]),
  fist: read([0.482, 0.661, 0.620, 0.558, 0.719, 0.432, 0.691, 0.320, 0.566, 0.321, 0.615, 0.307, 0.637, 0.214, 0.631, 0.329, 0.615, 0.368, 0.521, 0.322, 0.535, 0.248, 0.555, 0.381, 0.550, 0.388, 0.436, 0.349, 0.454, 0.276, 0.483, 0.396, 0.473, 0.408, 0.352, 0.378, 0.391, 0.328, 0.416, 0.397, 0.398, 0.411]),
  pointing_up: read([0.456, 0.743, 0.515, 0.662, 0.550, 0.561, 0.501, 0.502, 0.422, 0.495, 0.450, 0.439, 0.457, 0.329, 0.461, 0.259, 0.451, 0.196, 0.373, 0.472, 0.398, 0.422, 0.436, 0.523, 0.429, 0.555, 0.315, 0.518, 0.340, 0.487, 0.388, 0.574, 0.381, 0.593, 0.265, 0.574, 0.294, 0.539, 0.338, 0.592, 0.332, 0.611]),
  victory: read([0.488, 0.804, 0.573, 0.711, 0.593, 0.588, 0.497, 0.521, 0.401, 0.499, 0.530, 0.449, 0.545, 0.323, 0.548, 0.242, 0.551, 0.169, 0.444, 0.460, 0.419, 0.317, 0.403, 0.223, 0.384, 0.143, 0.374, 0.506, 0.342, 0.439, 0.392, 0.527, 0.424, 0.594, 0.313, 0.573, 0.292, 0.504, 0.336, 0.558, 0.372, 0.612])
}
const turn = (hand: Point[], degrees: number): Point[] => {
  const a = (degrees * Math.PI) / 180
  return hand.map(({ x, y }) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }))
}

describe('thumbs up and down', () => {
  it('knows a thumbs up from a photo, and its upside-down copy as a thumbs down', () => {
    expect(thumb(PHOTOS.thumb_up)).toBe('up')
    expect(thumb(PHOTOS.thumb_up.map((p) => ({ x: p.x, y: -p.y })))).toBe('down')
    expect(thumb(PHOTOS.thumb_up.map((p) => ({ x: -p.x, y: p.y })))).toBe('up')
  })
  it('allows a slanted hand but not a sideways one', () => {
    expect(thumb(turn(PHOTOS.thumb_up, 15))).toBe('up')
    expect(thumb(turn(PHOTOS.thumb_up, -15))).toBe('up')
    expect(thumb(turn(PHOTOS.thumb_up, 90))).toBeNull()
    expect(thumb(turn(PHOTOS.thumb_up, -90))).toBeNull()
  })
  it.each(['fist', 'pointing_up', 'victory'] as const)('does not take a %s for an answer, either way up', (name) => {
    expect(thumb(PHOTOS[name])).toBeNull()
    expect(thumb(turn(PHOTOS[name], 180))).toBeNull()
  })
})

describe('holding the thumb', () => {
  const feed = (hold: ReturnType<typeof createHold>, answer: 'up' | 'down' | null, from: number, to: number) => {
    const done: string[] = []
    let progress = 0
    for (let t = from; t < to; t += 50) {
      const r = hold(answer, t)
      progress = r.progress
      if (r.done) done.push(r.answer!)
    }
    return { done, progress }
  }
  /** A hold that has already seen the question without a thumb. */
  const armed = () => {
    const hold = createHold()
    feed(hold, null, -200, 0)
    return hold
  }
  it('answers once after a full second, and shows the way there', () => {
    const hold = armed()
    expect(feed(hold, 'up', 0, 500)).toEqual({ done: [], progress: expect.closeTo(0.45, 1) })
    expect(feed(hold, 'up', 500, 5000).done).toEqual(['up'])
  })
  it('starts over when the thumb changes or goes away', () => {
    const hold = armed()
    feed(hold, 'up', 0, 800)
    expect(feed(hold, 'down', 800, 1500).done).toEqual([])
    expect(feed(hold, null, 1500, 2000).progress).toBe(0)
  })
  it('forgives one lost frame', () => {
    const hold = armed()
    feed(hold, 'down', 0, 600)
    feed(hold, null, 600, 700)
    expect(feed(hold, 'down', 700, 1200).done).toEqual(['down'])
  })
  it('needs the thumb to go away before it answers again', () => {
    const hold = armed()
    feed(hold, 'up', 0, 1200)
    expect(feed(hold, 'up', 1200, 9000).done).toEqual([])
    feed(hold, null, 9000, 9500)
    expect(feed(hold, 'up', 9500, 11_000).done).toEqual(['up'])
  })
  it('a thumb that is already up when the question appears does nothing until it went away', () => {
    const hold = createHold()
    expect(feed(hold, 'up', 0, 3000)).toEqual({ done: [], progress: 0 })
    feed(hold, null, 3000, 3100)
    expect(feed(hold, 'up', 3100, 6000).done).toEqual([])
    feed(hold, null, 6000, 6200)
    expect(feed(hold, 'up', 6200, 7500).done).toEqual(['up'])
  })
  it('does not count time in which no frames came', () => {
    const hold = armed()
    feed(hold, 'up', 0, 500)
    expect(hold('up', 1500)).toEqual({ answer: 'up', progress: 0, done: false })
    expect(feed(hold, 'up', 1550, 2400).done).toEqual([])
    expect(feed(hold, 'up', 2400, 2700).done).toEqual(['up'])
  })
  it('a gap without frames does not count as a thumb that went away', () => {
    const hold = createHold()
    hold(null, 0)
    hold(null, 1000)
    expect(feed(hold, 'up', 1050, 3000).done).toEqual([])
  })
  it('a frame without the thumb never completes the hold', () => {
    const hold = armed()
    feed(hold, 'up', 0, 1000)
    expect(hold(null, 1000).done).toBe(false)
    expect(hold('up', 1050).done).toBe(true)
  })
})
