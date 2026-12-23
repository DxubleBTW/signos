import { BALL_FRAG, BALL_VERT, BLOB_FRAG, BLOB_VERT, HAND_FRAG, HAND_VERT } from './shaders'
import { bounds, type Joints } from './skeleton'

/** The drawing part: one WebGL2 canvas, three small programs, no library. */

export type Rgb = readonly [number, number, number]
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb

/** Top and bottom of each jelly. The first three are the app's yellow, pink and cream. */
export const FADES: readonly (readonly [Rgb, Rgb])[] = (
  [
    ['#fff0b0', '#ffb866'],
    ['#ffd2cd', '#ff8c96'],
    ['#fffdf6', '#ffd9bd'],
    ['#ffc58f', '#f4716a'],
    ['#f7a6bd', '#c4436f']
  ] as const
).map(([a, b]) => [rgb(a), rgb(b)])
const HAND = { top: rgb('#fffaf0'), low: rgb('#ffe0b0'), glow: rgb('#ff9566'), ink: rgb('#b8386a'), tips: rgb('#ff9a8c') }
const DEEP = rgb('#3a0a24')

export interface HandShape {
  joints: Joints
  /** Where the wrist is, and the size of one palm, in CSS pixels. */
  x: number
  y: number
  palm: number
  /** Trembling after a slap, 0 to 1. */
  wobble: number
  /** How clearly the pointer is pressed into the palm, 0 to 1. */
  mark: number
  /** How thick the fingers are. 1 is the mascot. */
  fat: number
}
export interface BallShape {
  x: number
  y: number
  r: number
  tone: number
  vx: number
  vy: number
  alpha: number
}
export interface BlobShape {
  x: number
  y: number
  edge: { x: number; y: number }[]
  tone: number
  alpha: number
}
export interface Clip {
  x: number
  y: number
  w: number
  h: number
}

const BALL_FLOATS = 14

export function createPaint(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return null

  const build = (vert: string, frag: string) => {
    const program = gl.createProgram()!
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag]
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    return program
  }
  const programs = { hand: build(HAND_VERT, HAND_FRAG), ball: build(BALL_VERT, BALL_FRAG), blob: build(BLOB_VERT, BLOB_FRAG) }
  const ok = Object.values(programs).every((p) => gl.getProgramParameter(p, gl.LINK_STATUS))
  if (!ok) {
    for (const p of Object.values(programs)) for (const s of gl.getAttachedShaders(p) ?? []) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s))
    return null
  }
  const names = new Map<string, WebGLUniformLocation | null>()
  const at = (p: keyof typeof programs, name: string) => {
    const key = `${p}.${name}`
    if (!names.has(key)) names.set(key, gl.getUniformLocation(programs[p], name))
    return names.get(key)!
  }
  const attr = (p: keyof typeof programs, name: string, size: number, stride: number, offset: number, every: number) => {
    const i = gl.getAttribLocation(programs[p], name)
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4)
    gl.vertexAttribDivisor(i, every)
  }

  const corners = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)

  const handArray = gl.createVertexArray()
  gl.bindVertexArray(handArray)
  attr('hand', 'corner', 2, 2, 0, 0)

  const ballArray = gl.createVertexArray()
  const ballBuffer = gl.createBuffer()
  gl.bindVertexArray(ballArray)
  attr('ball', 'corner', 2, 2, 0, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, ballBuffer)
  attr('ball', 'ball', 4, BALL_FLOATS, 0, 1)
  attr('ball', 'pull', 4, BALL_FLOATS, 4, 1)
  attr('ball', 'top', 3, BALL_FLOATS, 8, 1)
  attr('ball', 'low', 3, BALL_FLOATS, 11, 1)

  const blobArray = gl.createVertexArray()
  const blobBuffer = gl.createBuffer()
  gl.bindVertexArray(blobArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, blobBuffer)
  attr('blob', 'pos', 2, 5, 0, 0)
  attr('blob', 'rim', 3, 5, 2, 0)
  gl.bindVertexArray(null)

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  let [w, h, scale] = [1, 1, 1]
  let data = new Float32Array(BALL_FLOATS * 64)

  return {
    begin(width: number, height: number, ratio: number) {
      ;[w, h, scale] = [width, height, ratio]
      const [cw, ch] = [Math.round(w * ratio), Math.round(h * ratio)]
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw
        canvas.height = ch
      }
      gl.viewport(0, 0, cw, ch)
      gl.disable(gl.SCISSOR_TEST)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    /** Only draws inside a box from here on. */
    clip(box: Clip | null) {
      if (!box) return gl.disable(gl.SCISSOR_TEST)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(Math.round(box.x * scale), Math.round((h - box.y - box.h) * scale), Math.max(0, Math.round(box.w * scale)), Math.max(0, Math.round(box.h * scale)))
    },
    blob({ x, y, edge, tone, alpha }: BlobShape) {
      const [a, b] = FADES[tone]!
      const n = edge.length
      // The middle of each side is the corner of the outline, which keeps the edge round.
      const out = new Float32Array((n * 3 + 2) * 5)
      out.set([x, y, 0, 0, 0])
      const points: [number, number][] = []
      for (let i = 0; i < n; i++) {
        const [p, q, r] = [edge[(i + n - 1) % n]!, edge[i]!, edge[(i + 1) % n]!]
        for (const t of [0, 1 / 3, 2 / 3]) {
          const [ax, ay, bx, by] = [(p.x + q.x) / 2, (p.y + q.y) / 2, (q.x + r.x) / 2, (q.y + r.y) / 2]
          const u = 1 - t
          points.push([u * u * ax + 2 * u * t * q.x + t * t * bx, u * u * ay + 2 * u * t * q.y + t * t * by])
        }
      }
      points.push(points[0]!)
      points.forEach(([px, py], i) => {
        const d = Math.hypot(px - x, py - y) || 1
        out.set([px, py, (px - x) / d, -(py - y) / d, 1], (i + 1) * 5)
      })
      gl.useProgram(programs.blob)
      gl.uniform2f(at('blob', 'view'), w, h)
      gl.uniform3fv(at('blob', 'a'), a as unknown as number[])
      gl.uniform3fv(at('blob', 'b'), b as unknown as number[])
      gl.uniform1f(at('blob', 'alpha'), alpha)
      gl.bindVertexArray(blobArray)
      gl.bindBuffer(gl.ARRAY_BUFFER, blobBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLE_FAN, 0, points.length + 1)
    },
    balls(list: readonly BallShape[], shadows: boolean) {
      if (!list.length) return
      if (data.length < list.length * BALL_FLOATS) data = new Float32Array(list.length * BALL_FLOATS * 2)
      list.forEach((b, i) => {
        const speed = Math.hypot(b.vx, b.vy)
        const [a, c] = FADES[b.tone]!
        const o = i * BALL_FLOATS
        data[o] = b.x
        data[o + 1] = b.y
        data[o + 2] = b.r
        data[o + 3] = b.alpha
        data[o + 4] = speed > 1 ? b.vx / speed : 1
        data[o + 5] = speed > 1 ? b.vy / speed : 0
        // Fast balls stretch.
        data[o + 6] = Math.min(0.24, speed / 3600)
        data[o + 7] = 0
        data.set(a, o + 8)
        data.set(c, o + 11)
      })
      gl.useProgram(programs.ball)
      gl.uniform2f(at('ball', 'view'), w, h)
      gl.uniform3fv(at('ball', 'deep'), DEEP as unknown as number[])
      gl.bindVertexArray(ballArray)
      gl.bindBuffer(gl.ARRAY_BUFFER, ballBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, list.length * BALL_FLOATS), gl.DYNAMIC_DRAW)
      if (shadows) {
        gl.uniform1f(at('ball', 'shadow'), 1)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length)
      }
      gl.uniform1f(at('ball', 'shadow'), 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length)
    },
    hand({ joints, x, y, palm, wobble, mark, fat }: HandShape, time: number) {
      const box = bounds(joints)
      gl.useProgram(programs.hand)
      gl.uniform4f(at('hand', 'box'), box.x0, box.y0, box.x1, box.y1)
      gl.uniform2f(at('hand', 'origin'), x, y)
      gl.uniform1f(at('hand', 'palm'), palm)
      gl.uniform2f(at('hand', 'view'), w, h)
      gl.uniform3fv(at('hand', 'j'), joints)
      gl.uniform3fv(at('hand', 'top'), HAND.top as unknown as number[])
      gl.uniform3fv(at('hand', 'low'), HAND.low as unknown as number[])
      gl.uniform3fv(at('hand', 'glow'), HAND.glow as unknown as number[])
      gl.uniform3fv(at('hand', 'ink'), HAND.ink as unknown as number[])
      gl.uniform3fv(at('hand', 'tips'), HAND.tips as unknown as number[])
      gl.uniform1f(at('hand', 'wobble'), wobble)
      gl.uniform1f(at('hand', 'time'), time)
      gl.uniform1f(at('hand', 'mark'), mark)
      gl.uniform1f(at('hand', 'fat'), fat)
      gl.bindVertexArray(handArray)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    lost: () => gl.isContextLost()
  }
}
export type Paint = NonNullable<ReturnType<typeof createPaint>>
