import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { color } from '../../../site/src/draw/canvas'
import { makeCord, softSpot } from '../../../site/src/world/cord'
import { drawScreen, type Show } from '../../../site/src/world/screen'
import { makeComputer, makeThing, THINGS, WEBCAM, type Thing } from '../../../site/src/world/things'
import { mix } from '../ease'
import { makeBalls, makeCloud, makeKey, makeKeys, makeMic, makeMouse } from './props'
import { FAR, FOV, H, place, PX, W, type Facing, type Pose } from './space'

export type Toy = Thing | 'key' | 'mouse' | 'mic' | 'cloud'
export interface Put {
  /** In pixels, and a depth. */
  x: number
  y: number
  z?: number
  size: number
  rx?: number
  ry?: number
  rz?: number
}
export interface Shot {
  /** Somewhere in the room, facing the viewer, or on the way between the two. */
  pose: Pose
  face: Facing
  faced: number
  show: Show
  /** The desktop covers the screen. */
  desk: boolean
  toys: Partial<Record<Toy, Put>>
  balls?: (i: number) => Put & { blue: number }
  keys?: (i: number) => Put & { blue: number; name: string }
  cords: { points: Vector3[]; thick: number; tip?: string }[]
  /** The light next to the webcam, from 1. */
  eye: number
}

export const BALLS = 23
export const KEYS = 54
const HALF = { x: 2.12, y: 1.325 }

function build() {
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.setPixelRatio(1.5)
  renderer.setSize(W, H, false)
  const scene = new Scene()
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.5
  const camera = new PerspectiveCamera(FOV, W / H, 1, 60)
  camera.position.z = FAR
  camera.updateMatrixWorld()
  scene.add(new HemisphereLight(color('toy-white'), color('toy-mid'), 0.9))
  const sun = new DirectionalLight(color('toy-white'), 1.55)
  sun.position.set(-5, 9, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 7
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 34 })
  scene.add(sun)

  const pc = makeComputer()
  const inner = new Group()
  pc.all.position.set(0, -1.25, -0.9)
  const ground = new Mesh(new PlaneGeometry(7.6, 5.6), new MeshBasicMaterial({ color: color('blue-deep'), alphaMap: softSpot(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.34 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -1.62, 0.7)
  inner.add(pc.all, ground)
  const rig = new Group()
  rig.add(inner)
  scene.add(rig)

  const toys = Object.fromEntries([...THINGS.map((n) => [n, makeThing(n)]), ['key', makeKey()], ['mouse', makeMouse()], ['mic', makeMic()], ['cloud', makeCloud()]]) as Record<Toy, Group>
  scene.add(...Object.values(toys))
  const [balls, keys] = [makeBalls(BALLS), makeKeys(KEYS)]
  scene.add(balls.group, keys.group)
  const cords = Array.from({ length: 3 }, () => ['toy-deep', 'toy-mid'].map((tip) => ({ tip, ...makeCord(720, tip) })))
  for (const c of cords.flat()) scene.add(c.mesh)

  // Where the middle of the screen is, when the lid stands straight.
  pc.lid.rotation.x = -0.16
  inner.rotation.x = 0.16
  rig.updateMatrixWorld(true)
  const mid = pc.screen.getWorldPosition(new Vector3())
  let shown = ''

  const put = (o: Group | Mesh, p: Put) => {
    o.visible = p.size > 0.004
    place(p.x, p.y, p.z ?? 0, o.position)
    o.scale.setScalar(Math.max(0.001, p.size))
    o.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)
  }

  /** Draws one picture, and returns the four corners of the screen in it. */
  function draw(s: Shot, back: CanvasRenderingContext2D, front: CanvasRenderingContext2D): number[][] {
    // Two ways to stand, and a mix of both.
    const a = { k: s.pose.wide / PX / pc.width, tip: s.pose.tip, turn: s.pose.turn, x: (s.pose.x - W / 2) / PX, y: (H / 2 - s.pose.y) / PX }
    const unit = ((2 * HALF.x) / 1280) * PX
    const k = (FAR * s.face.s) / (FAR * unit + s.face.s * mid.z)
    const f = FAR / (FAR - mid.z * k)
    const b = { k, tip: 0.16, turn: 0, x: (s.face.x + (640 - s.face.dx) * s.face.s - W / 2) / PX / f, y: (H / 2 - (s.face.y + (400 - s.face.dy) * s.face.s)) / PX / f - mid.y * k }
    const m = s.faced
    rig.scale.setScalar(Math.exp(mix(Math.log(a.k), Math.log(b.k), m)))
    rig.position.set(mix(a.x, b.x, m), mix(a.y, b.y, m), 0)
    inner.rotation.set(mix(a.tip, b.tip, m), mix(a.turn, b.turn, m), 0)
    pc.lid.rotation.x = mix(Math.PI / 2 - 0.02, -0.16, mix(s.pose.lid, 1, m))
    pc.eye.scale.setScalar(s.eye)

    const key = JSON.stringify(s.show)
    if (key !== shown) {
      shown = key
      drawScreen(pc.paper, s.show)
      pc.picture.needsUpdate = true
    }
    for (const [name, g] of Object.entries(toys)) {
      const p = s.toys[name as Toy]
      if (p) put(g, p)
      else g.visible = false
    }
    balls.group.visible = Boolean(s.balls)
    if (s.balls) balls.each.forEach(({ mesh, paint }, i) => (((p) => (put(mesh, p), paint(p.blue, 'toy-mid')))(s.balls!(i))))
    keys.group.visible = Boolean(s.keys)
    if (s.keys) keys.each.forEach(({ mesh, paint }, i) => (((p) => (put(mesh, p), paint(p.blue, p.name)))(s.keys!(i))))
    cords.forEach((pair, i) => {
      const c = s.cords[i]
      for (const { tip, mesh, draw } of pair) {
        if (c && c.points.length > 3 && (c.tip ?? 'toy-deep') === tip) draw(c.points, c.thick)
        else mesh.visible = false
      }
    })

    rig.visible = true
    renderer.render(scene, camera)
    back.clearRect(0, 0, W, H)
    back.drawImage(canvas, 0, 0, W, H)
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => {
      const v = pc.screen.localToWorld(new Vector3(x! * HALF.x, y! * HALF.y, 0)).project(camera)
      return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]
    })
    front.clearRect(0, 0, W, H)
    if (s.desk) {
      // The desktop lies over the computer, so what flies in front of it is drawn once more.
      rig.visible = false
      renderer.render(scene, camera)
      front.drawImage(canvas, 0, 0, W, H)
    }
    return corners
  }
  /** Where the webcam is in the picture. */
  function webcam(): Vector3 {
    return pc.lid.localToWorld(new Vector3(0, WEBCAM.y + 0.06, WEBCAM.z))
  }
  return { draw, webcam }
}

/** The CSS matrix that lays a box of w by h over four corners. */
function over(w: number, h: number, c: number[][]): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = c as [[number, number], [number, number], [number, number], [number, number]]
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3]
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3]
  const z = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / z
  const q = (dx1 * dy3 - dx3 * dy1) / z
  const n = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v)
  return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, n(g / w), (x3 - x0 + q * x3) / h, (y3 - y0 + q * y3) / h, 0, n(q / h), 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`
}

let world: ReturnType<typeof build> | null = null

export function World({ shot, children }: { shot: Shot; children: ReactNode }) {
  const [back, front] = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)]
  const desk = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    world ??= build()
    const corners = world.draw(shot, back.current!.getContext('2d')!, front.current!.getContext('2d')!)
    if (desk.current) desk.current.style.transform = over(1280, 800, corners)
  })
  const full = { position: 'absolute', inset: 0 } as const
  return (
    <>
      <canvas ref={back} width={W} height={H} style={full} />
      {shot.desk && (
        <div ref={desk} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 800, transformOrigin: '0 0', overflow: 'clip', borderRadius: 34 }}>
          {children}
        </div>
      )}
      <canvas ref={front} width={W} height={H} style={full} />
    </>
  )
}
