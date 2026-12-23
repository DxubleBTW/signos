/**
 * The SignOS hand as a small skeleton in 3D: 21 points in the same order as the hand tracker uses.
 * The unit is one palm (wrist to middle knuckle). x goes right, y goes up, z comes toward the viewer.
 * These are plain poses for a mascot. None of them is meant as a sign.
 */
export type Joints = Float32Array
export const JOINTS = 21

export interface Pose {
  /** How far each finger is folded, from the first finger to the little one. 0 is straight, 1 is a fist. */
  curl: [number, number, number, number]
  /** Thumb: how much it lies across the palm, and how much it sticks out to the side. Both 0 is the open hand. */
  fold: number
  out: number
  /** Fingers apart (1) or together (0). */
  fan: number
  /** Turns of the whole hand in radians: in the picture, around the arm, and toward the viewer. */
  roll: number
  yaw: number
  pitch: number
}

const pose = (p: Partial<Pose>): Pose => ({ curl: [0, 0, 0, 0], fold: 0, out: 0, fan: 1, roll: 0, yaw: 0, pitch: 0, ...p })

export const POSES = {
  open: pose({ curl: [0.04, 0.02, 0.04, 0.07], yaw: -0.12 }),
  rest: pose({ curl: [0.16, 0.22, 0.27, 0.33], fold: 0.1, fan: 0.7, yaw: -0.2, roll: 0.05 }),
  fist: pose({ curl: [1, 1, 1, 1], fold: 1, fan: 0.1, yaw: -0.2 }),
  up: pose({ curl: [1, 1, 1, 1], out: 1, fan: 0.1, roll: -1.5, yaw: 0.1, pitch: 0.12 }),
  down: pose({ curl: [1, 1, 1, 1], out: 1, fan: 0.1, roll: 1.62, yaw: 0.1, pitch: -0.12 }),
  point: pose({ curl: [0, 1, 1, 1], fold: 0.85, fan: 0.4, yaw: -0.15 })
} satisfies Record<string, Pose>
export type PoseName = keyof typeof POSES

const FINGERS = [
  { at: [-0.41, 0.95, 0.02], aim: [-0.2, 1], bones: [0.4, 0.27, 0.21] },
  { at: [-0.07, 1.02, 0.05], aim: [-0.04, 1], bones: [0.45, 0.3, 0.23] },
  { at: [0.26, 0.95, 0.03], aim: [0.13, 1], bones: [0.41, 0.28, 0.22] },
  { at: [0.56, 0.78, -0.03], aim: [0.34, 1], bones: [0.32, 0.22, 0.19] }
] as const
/** Three thumbs to mix: open, across the palm, and straight out to the side. */
const THUMB = {
  open: [-0.27, 0.2, 0.08, -0.58, 0.47, 0.16, -0.84, 0.74, 0.18, -1.05, 0.97, 0.16],
  fold: [-0.27, 0.22, 0.14, -0.47, 0.55, 0.42, -0.24, 0.76, 0.66, 0.06, 0.8, 0.7],
  out: [-0.25, 0.3, 0.1, -0.55, 0.62, 0.18, -0.93, 0.74, 0.18, -1.27, 0.79, 0.14]
}
/** The middle of the palm, which the whole hand turns around. */
const PIVOT = [0.02, 0.62, 0.05] as const

/** Writes the 21 points of a pose. */
export function place(p: Pose, out: Joints = new Float32Array(JOINTS * 3)): Joints {
  out.fill(0, 0, 3)
  const open = 1 - p.fold - p.out
  for (let i = 0; i < 12; i++) out[3 + i] = THUMB.open[i]! * open + THUMB.fold[i]! * p.fold + THUMB.out[i]! * p.out
  FINGERS.forEach(({ at, aim, bones }, f) => {
    let [x, y, z] = at as unknown as [number, number, number]
    const c = p.curl[f]!
    const ax = aim[0] * p.fan
    const len = Math.hypot(ax, aim[1])
    const [ux, uy] = [ax / len, aim[1] / len]
    let i = (5 + f * 4) * 3
    out[i++] = x
    out[i++] = y
    out[i++] = z
    // Fingers always bend a little toward the viewer, and each joint adds to the one before it.
    let bend = 0.07 + c * 1.36
    bones.forEach((bone, b) => {
      x += ux * Math.cos(bend) * bone
      y += uy * Math.cos(bend) * bone
      z += Math.sin(bend) * bone
      out[i++] = x
      out[i++] = y
      out[i++] = z
      bend += 0.06 + c * (b === 0 ? 1.6 : 0.75)
    })
  })
  turn(out, p.roll, p.yaw, p.pitch)
  return out
}

function turn(out: Joints, roll: number, yaw: number, pitch: number): void {
  const [cr, sr, cy, sy, cp, sp] = [Math.cos(roll), Math.sin(roll), Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
  for (let i = 0; i < out.length; i += 3) {
    let [x, y, z] = [out[i]! - PIVOT[0], out[i + 1]! - PIVOT[1], out[i + 2]! - PIVOT[2]]
    ;[y, z] = [y * cp - z * sp, y * sp + z * cp]
    ;[x, z] = [x * cy + z * sy, z * cy - x * sy]
    ;[x, y] = [x * cr - y * sr, x * sr + y * cr]
    out[i] = x + PIVOT[0]
    out[i + 1] = y + PIVOT[1]
    out[i + 2] = z + PIVOT[2]
  }
}

/** A spring for each number of a pose, so fingers go past the mark and come back. */
export function createPoser(start: Pose = POSES.rest) {
  const read = (p: Pose) => [...p.curl, p.fold, p.out, p.fan, p.roll, p.yaw, p.pitch]
  const now = read(start)
  const speed = now.map(() => 0)
  const write = (): Pose => ({ curl: [now[0]!, now[1]!, now[2]!, now[3]!], fold: now[4]!, out: now[5]!, fan: now[6]!, roll: now[7]!, yaw: now[8]!, pitch: now[9]! })
  return {
    /** Returns true while it is still moving. */
    step(goal: Pose, dt: number): boolean {
      let busy = false
      read(goal).forEach((g, i) => {
        speed[i]! += ((g - now[i]!) * 150 - speed[i]! * 15) * dt
        now[i]! += speed[i]! * dt
        if (Math.abs(speed[i]!) + Math.abs(g - now[i]!) > 0.002) busy = true
      })
      return busy
    },
    jump(goal: Pose) {
      read(goal).forEach((g, i) => ((now[i] = g), (speed[i] = 0)))
    },
    pose: write
  }
}

/** Box around the points, with room for the flesh. */
export function bounds(j: Joints): { x0: number; y0: number; x1: number; y1: number } {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < j.length; i += 3) {
    x0 = Math.min(x0, j[i]!)
    x1 = Math.max(x1, j[i]!)
    y0 = Math.min(y0, j[i + 1]!)
    y1 = Math.max(y1, j[i + 1]!)
  }
  return { x0: x0 - 0.34, y0: y0 - 0.34, x1: x1 + 0.34, y1: y1 + 0.34 }
}
