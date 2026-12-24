import { Vector3 } from 'three'
import type { Show } from '../../site/src/world/screen'
import { moments } from './bar'
import moves from './data/moves.json'
import type { Desk } from './Desktop'
import { arrive, clamp, go, mix, smooth, spring } from './ease'
import type { Put, Shot, Toy } from './stage/World'
import { along, facing, flight, on, place, pose, type Facing, type Pose, type Stop, type Way } from './stage/space'
import type { Times } from './time'

/** The direction of the film: where everything is at one moment. It holds nothing between frames. */

/**
 * A path that a hand took, laid out in time from left to right so that it can be followed. The points in moves.json are in hand lengths.
 * `k` is pixels for one hand length, and `spread` how far time carries it to the right.
 */
function signed(raw: number[][], x: number, y: number, k: number, spread: number, until: number, z = 1.4): Vector3[] {
  const points = raw.map((_, i) => [0, 1].map((axis) => [1, 4, 6, 4, 1].reduce((sum, w, d) => sum + (raw[clamp(i + d - 2, 0, raw.length - 1)]![axis]! * w) / 16, 0)))
  const mid = [0, 1].map((axis) => (Math.min(...points.map((p) => p[axis]!)) + Math.max(...points.map((p) => p[axis]!))) / 2)
  const way: Way = points.map((p, i) => [i, x + (p[0]! - mid[0]!) * k + (i / points.length - 0.5) * spread, y + (p[1]! - mid[1]!) * k, z + Math.sin(i * 0.25) * 0.3])
  const end = clamp(until) * (points.length - 1)
  return end < 0.2 ? [] : Array.from({ length: Math.ceil(end * 6) + 1 }, (_, i, all = Math.ceil(end * 6)) => on(way, (i / all) * end))
}
/** Pulls a cord into one point, the tip first. */
const into = (points: Vector3[], goal: Vector3, t: number) => (t <= 0 ? points : points.map((p, i) => p.clone().lerp(goal, smooth(clamp(t * 2.2 - (1 - i / points.length) * 1.2)))))

export function direct(t: Times, now: number): { shot: Shot; desk: Desk } {
  const p = t.parts
  const m = moments(t)
  const s = (i: number) => p[i]!.start
  const e = (i: number) => p[i]!.end

  // 1. Three ways that work, and one that does not.
  const [type, click, talk] = [t.at(0, 'type'), t.at(0, 'click'), t.at(0, 'talk')]
  const sign = t.at(0, 'sign to it')
  const hop = (at: number) => (now < at ? 0 : Math.sin(clamp((now - at) / 0.5) * Math.PI))
  const leave = go(now, e(0) - 0.35, 0.7)
  const tool = (at: number, x: number, y: number, size: number, turn: number): Put => {
    const a = spring(now, at - 0.3, 1.5, 0.55)
    return { x: mix(-260, x, a) + hop(at + 0.15) * 70, y: mix(y + 240, y, a) + hop(at + 0.15) * -40 + leave * 1100, z: 0.6, size: size * (1 - 0.1 * hop(at + 0.15)), rx: 0.32, ry: turn + (1 - a) * 2.4, rz: -0.1 + (1 - a) * 0.8 }
  }
  const toys: Partial<Record<Toy, Put>> = {}
  if (now < s(1) + 1) {
    toys.key = tool(type, 280, 300, 1.12, 0.36)
    toys.mouse = tool(click, 610, 560, 1.05, 0.5)
    toys.mic = tool(talk, 270, 745, 1.02, 0.3)
  }

  // 2. 23 people.
  const count = t.at(1, '22 of 23')
  const balls =
    now > s(1) - 0.2 && now < s(2) + 1.1
      ? (i: number) => {
          const row = i < 12 ? 0 : 1
          const n = row ? i - 12 : i
          const x = (row ? 226 : 156) + n * 146
          const drop = spring(now, s(1) - 0.1 + i * 0.028, 1.5, 0.5)
          const out = go(now, s(2) - 0.25 + (22 - i) * 0.012, 0.7)
          const on = go(now, count + i * 0.045, 0.35)
          return { x, y: mix(-160, 640 + row * 138, drop) - Math.sin(on * Math.PI) * 26 * (i < 22 ? 1 : 0) + out * 900, z: 0, size: 0.98, blue: i < 22 ? on : 0 }
        }
      : undefined

  // The computer walks through the film.
  const away = pose(1700, 1750, 900, 0.5, -0.9)
  const stops: Stop<Pose>[] = [
    [0, 0, pose(1260, 640, 1010, 0.5, -0.62, 0)],
    [0, 1.15, pose(1260, 545, 1010, 0.32, -0.42, 1)],
    [e(0) - 0.3, 0.8, away],
    [s(2) - 0.2, 0.9, pose(1310, 560, 1000, 0.28, -0.44)],
    [e(6) - 0.1, 0.9, pose(960, 1900, 1100, 0.7, 0)],
    [s(8) - 0.25, 0.1, pose(960, 1900, 1100, 0.7, 0)],
    [e(8) - 0.2, 1, pose(700, 620, 840, 0.32, 0.34)],
    [e(9) - 0.35, 1, pose(1330, 560, 900, 0.3, -0.4)]
  ]
  const float = Math.sin(now * 1.5) * 7
  const stand = along(now, stops)
  const wide = facing(1.12, 640, 400, 960, 478)
  const near = facing(1.72, 640, 800, 960, 952)
  const faces: Stop<Facing>[] = [
    [0, 0, wide],
    [m.close[0] - 0.5, 1.1, near],
    [m.closes - 0.25, 0.8, wide],
    [m.open - 0.1, 0.8, near],
    [m.opens - 0.35, 0.7, facing(1.3, 640, 800, 960, 948)],
    [m.closeAgain + 0.2, 0.7, near],
    [e(5) - 0.4, 0.9, wide],
    [m.knew - 0.55, 0.9, facing(1.56, 640, 800, 960, 950)],
    [m.shows - 0.1, 0.8, wide],
    [s(8) - 0.3, 0, facing(1.17, 640, 400, 960, 475)],
    // The recording: closer for the question, and back to see the window close.
    [s(8) + 1.7, 1, facing(1.62, 640, 800, 960, 950)],
    [s(8) + 6.3, 0.8, facing(1.17, 640, 400, 960, 475)]
  ]
  const faced = go(now, e(2) - 0.55, 1.1) - go(now, e(6) - 0.15, 0.9) + go(now, s(8) - 0.25, 1) - go(now, e(8) - 0.2, 1)
  const deskOn = (now > e(2) + 0.35 && now < e(6) + 0.75) || (now > s(8) - 0.3 && now < e(8) + 0.6)

  // The screen has few words, for anyone who watches without sound.
  let show: Show = { kind: 'rest', text: '' }
  const typed = (from: number) => clamp((now - from) / 0.3)
  if (now > type && now < s(1) + 1) show = { kind: 'done', text: now < click ? 'Type' : now < talk ? 'Click' : 'Talk', part: typed(now < click ? type : now < talk ? click : talk) }
  if (now > sign && now < s(1) + 1) show = { kind: 'no', text: 'Sign', part: typed(sign) }

  if (now > t.at(2, 'Now you') && now < e(2) - 0.45) show = { kind: 'done', text: 'Sign', part: typed(t.at(2, 'Now you')) }

  const cords: Shot['cords'] = []
  // The line comes to the webcam, and is turned away.
  const cam = { x: 1168, y: 224 }
  if (now < s(1) + 0.3) {
    const way: Way = [[sign - 1.5, -260, 180, 2], [sign - 1.05, 260, 90, 2.4], [sign - 0.65, 640, 190, 2.4], [sign - 0.3, 940, 120, 1.6], [sign, cam.x - 60, cam.y - 90, 0.8], [sign + 0.18, 1010, 60, 1.6], [sign + 0.42, 800, 230, 2.6], [sign + 0.7, 760, 700, 3], [sign + 0.95, 640, 1300, 3]]
    cords.push({ points: flight(way, now, now > sign ? 0.7 : 0.95), thick: 0.24 })
  }
  // The same line, and this time the webcam takes it.
  const meet = t.at(2, 'Now you') - 0.1
  if (now > s(2) - 0.3 && now < meet + 1.4) {
    const way: Way = [[meet - 1.6, -260, 900, 2], [meet - 1.2, 250, 860, 2.4], [meet - 0.85, 700, 720, 2.8], [meet - 0.5, 1080, 560, 2.6], [meet - 0.22, 1290, 380, 1.6], [meet, 1214, 246, 0.35]]
    cords.push({ points: flight(way, now, 0.95), thick: 0.24 })
  }
  // 4. The path that a hand took for "Close Notepad".
  const eye = place(960, 26, 0.2)
  if (now > m.signs && now < m.close[1] + 0.6) {
    const taken = clamp((now - m.close[0] + 0.55) / 1.1)
    cords.push({ points: into(signed(moves.closeNotepad, 900, 400, 74, 900, (now - m.signs) / 2.2), eye, taken), thick: 0.21 * (1 - taken * 0.5) })
  }
  // 7. The path for "Show the desktop". The one that SignOS knows comes next to it, and they match.
  const follow = m.follows + 0.2
  const meets = go(now, m.knew - 1.15, 0.8)
  if (now > follow - 0.7 && now < m.knew + 0.6) {
    const gone = go(now, m.knew - 0.12, 0.6)
    const two = [moves.desktopLive, moves.desktopKnown]
    two.forEach((path, i) => {
      const side = i ? 1 : -1
      const line = signed(path, 960 + side * mix(345, 0, meets), 390 + side * mix(0, 12, meets), 96, 440, (now - (follow - 0.6) - i * 0.25) / 1.3, 1.4 - i * 0.3)
      cords.push({ points: into(line, eye, gone), thick: 0.2 * (1 - gone * 0.6), tip: i ? 'toy-mid' : 'toy-deep' })
    })
  }

  // 8. 54 keys, one for each test command.
  const alone = t.at(7, '25 right')
  const both = t.at(7, '48')
  const once = t.at(7, 'show it once')
  const keys =
    now > s(7) - 0.3 && now < e(7) + 0.9
      ? (i: number) => {
          const [col, row] = [i % 9, Math.floor(i / 9)]
          const at = i < 25 ? alone - 0.5 + i * 0.022 : i < 48 ? both - 0.3 + (i - 25) * 0.026 : i === 48 ? once + 0.25 : 1e9
          const press = clamp((now - at) / 0.4)
          const up = spring(now, s(7) - 0.25 + (col + row) * 0.03, 1.6, 0.6)
          const out = go(now, e(7) - 0.3 + (8 - col) * 0.02, 0.65)
          return { x: 860 + col * 112 + (1 - up) * 1300 + out * 1500, y: 210 + row * 112, z: -Math.sin(press * Math.PI) * 0.5, size: 0.98, rx: -0.2, ry: -0.24, blue: smooth(press * 1.4), name: i < 25 ? 'toy-mid' : 'toy-deep' }
        }
      : undefined

  // 10. The picture leaves for Sign-Speak. The movement stays. The list is on the right.
  const straight = t.at(9, 'goes straight') - 0.15
  const stay = t.at(9, 'Your movements')
  const cut = e(9) - 0.3
  if (now > s(9) - 0.2 && now < s(10) + 0.8) {
    const out = go(now, cut, 0.6)
    const a = spring(now, s(9) + 0.25, 1.4, 0.6)
    toys.cloud = { x: 1010 + (1 - a) * 300, y: mix(-240, 215, a) + float - out * 700, z: 0, size: 1.12, ry: -0.25 }
    const go1 = clamp((now - straight) / 1.1)
    if (go1 > 0 && now < cut + 0.4) {
      const way: Way = [[0, 726, 352, 0.3], [0.35, 720, 170, 0.9], [0.7, 850, 130, 1], [1, 968, 214, 0.6]]
      cords.push({ points: flight(way, go1 * (1 - out), 2), thick: 0.13 })
    }
    if (now > stay && now < cut + 0.6) {
      // A small loop that turns above the keyboard and never leaves it.
      const grow = arrive(now, stay, 0.8) * (1 - out)
      const points = Array.from({ length: 120 }, (_, i) => {
        const q = now * 2.2 - (1 - i / 119) * 5.2 * grow
        return place(650 + Math.cos(q) * 200, 775 + Math.sin(q * 2) * 46, 1.4 + Math.sin(q) * 0.5)
      })
      cords.push({ points, thick: 0.15 * grow, tip: 'toy-mid' })
    }
  }

  // 11. The apps come out, and the line goes around the computer.
  if (now > s(10) - 0.2) {
    const around: [Toy, number, number, number, number][] = [['note', 930, 250, 0.4, 0.85], ['web', 1690, 190, -0.4, 0.8], ['mail', 1800, 560, 0.4, 0.74], ['sound', 1010, 800, 1, 0.7], ['calc', 1640, 850, 1.1, 0.68], ['weather', 1330, 130, -1, 0.8]]
    around.forEach(([name, x, y, z, size], i) => {
      const a = spring(now, s(10) + 0.3 + i * 0.09, 1.25, 0.5)
      toys[name] = { x: mix(1330, x, a), y: mix(480, y, a) + Math.sin(now * 1.3 + i * 1.7) * 9, z: z * a, size: size * a, rx: 0.18 - i * 0.05, ry: -0.35 + i * 0.13, rz: (i % 3) * 0.12 - 0.1 }
    })
    const first = s(10) + 0.5
    if (now > first) {
      const long = Math.min(2.3, now - first)
      cords.push({
        points: Array.from({ length: 160 }, (_, i) => {
          const q = (now - long * (1 - i / 159)) * 1.5
          return place(1330 + Math.cos(q) * 520, 560 + Math.sin(q * 2) * 90, Math.sin(q) * 2.4)
        }),
        thick: 0.2 * arrive(now, first, 0.8)
      })
    }
    show = { kind: now > t.at(10, 'SignOS') ? 'done' : 'rest', text: 'Sign', part: clamp((now - t.at(10, 'SignOS')) / 0.3) }
  }

  const desk: Desk = {
    note: arrive(now, e(2) + 0.5, 0.45) - (now > m.closes ? go(now, m.closes + 0.05, 0.22) : 0) + (now > m.opens ? arrive(now, m.opens, 0.4) : 0),
    web: arrive(now, e(2) + 0.35, 0.45),
    down: go(now, m.shows - 0.02, 0.5),
    bar: arrive(now, e(2) + 0.45, 0.6)
  }
  return {
    shot: { pose: { ...stand, y: stand.y + float * (1 - faced) }, face: along(now, faces), faced, show, desk: deskOn, toys, balls, keys, cords, eye: 1 + (faced > 0.5 ? 0.6 + Math.sin(now * 5) * 0.25 : 0) },
    desk
  }
}
