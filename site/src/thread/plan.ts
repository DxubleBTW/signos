import { clamp, smooth } from './frame'

/** How scrolling turns into a place in the world. The camera rests at each scene and travels between them. */

export const SCENES = ['top', 'sign', 'ask', 'drive', 'dont', 'hand', 'end'] as const
export type SceneId = (typeof SCENES)[number]

/** Column and row of each scene, in screens. The free space between rows is where the ribbon grows out of the first scene and floods the last one. */
export const PLACES: Record<SceneId, [number, number]> = { top: [0, 0], sign: [0, 1.4], ask: [1.08, 1.4], drive: [1.08, 2.5], dont: [0, 2.5], hand: [0, 3.55], end: [0, 5.05] }

/** Lengths in screens of scrolling. */
const REST = [0.2, 0.55, 0.6, 0.6, 0.55, 0.55, 0.12]
const TRAVEL = 0.95
/** All of the scrolling, without the screen that stays. */
export const LENGTH = REST.reduce((a, b) => a + b, 0) + TRAVEL * (REST.length - 1)

export const restOf = (i: number): [number, number] => {
  const from = REST.slice(0, i).reduce((a, b) => a + b, 0) + i * TRAVEL
  return [from, from + REST[i]!]
}

export interface Shot {
  /** The scene the camera is at or comes from. */
  scene: number
  /** 0 while it rests, then up to 1 on the way to the next one. */
  way: number
  /** From 0 to 1 while it rests, for things that go on while the camera stays. */
  rest: number
}
/** `at` is in screens scrolled. */
export function shotAt(at: number): Shot {
  for (let i = 0; i < SCENES.length; i++) {
    const [from, to] = restOf(i)
    if (at <= to || i === SCENES.length - 1) return { scene: i, way: 0, rest: clamp((at - from) / (to - from)) }
    if (at < to + TRAVEL) return { scene: i, way: (at - to) / TRAVEL, rest: 1 }
  }
  return { scene: SCENES.length - 1, way: 0, rest: 1 }
}

/** The middle of the picture in screens, and how much of the world is in it. The camera steps back while it travels. */
export function cameraAt(at: number): { x: number; y: number; zoom: number } {
  const { scene, way } = shotAt(at)
  const a = PLACES[SCENES[scene]!]
  const b = PLACES[SCENES[Math.min(scene + 1, SCENES.length - 1)]!]
  const t = smooth(way)
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, zoom: 1 - 0.16 * Math.sin(Math.PI * t) }
}

/** Where the ribbon comes up out of the last scene, from 0 to 1 across the window. On a phone it stays clear of the words. */
export const footAt = (width: number): number => (width > 760 ? 0.5 : 0.84)
