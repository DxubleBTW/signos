import { DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import traces from '../data/traces.json'
import { calm } from '../draw/calm'
import { clamp, ease, mix, onFrame, smooth } from '../draw/frame'
import { color } from '../draw/canvas'
import { makeCord, rounder, softSpot } from './cord'
import { drawScreen, type Show } from './screen'
import { makeComputer, makeThing, THINGS, WEBCAM, type Thing } from './things'

/** One 3D scene behind the whole first page. The page tells it where the visitor is, and what the computer shows. */

/** Where the computer stands in each part. x and y go from -1 to 1 across the window, `wide` is a part of its width. */
interface Pose {
  x: number
  y: number
  wide: number
  tip: number
  turn: number
  lid: number
}
const pose = (x: number, y: number, wide: number, tip: number, turn: number, lid = 1): Pose => ({ x, y, wide, tip, turn, lid })
const WIDE: Pose[] = [pose(0.4, -0.12, 0.41, 0.36, -0.52), pose(0.42, -0.08, 0.44, 0.2, -0.32), pose(0.46, -0.04, 0.46, 0.12, -0.2), pose(0.4, -0.1, 0.43, 0.32, -0.55), pose(0.46, -0.08, 0.4, 0.24, -0.4), pose(0.42, -0.1, 0.36, 0.3, 0.42)]
const TALL: Pose[] = [pose(0, -0.4, 0.78, 0.4, -0.42), pose(0, -0.26, 0.86, 0.24, -0.24), pose(0, -0.2, 0.86, 0.14, -0.12), pose(0, -0.3, 0.8, 0.34, -0.42), pose(0.04, 0.46, 0.56, 0.22, -0.3), pose(0, -0.36, 0.76, 0.34, 0.36)]

/** The apps around the first and the last screen: x, y, z and size. */
type Spot = readonly [number, number, number, number]
const AROUND: Record<Thing, { wide: Spot; tall: Spot; end: Spot; endTall: Spot }> = {
  note: { wide: [0.06, 0.5, 0.4, 0.92], tall: [-0.66, -0.06, 0, 0.46], end: [0.02, 0.16, 0.6, 0.85], endTall: [-0.7, 0.06, 0, 0.48] },
  web: { wide: [0.84, 0.56, -0.6, 0.9], tall: [0.62, -0.02, 0, 0.48], end: [0.2, 0.66, -0.6, 0.9], endTall: [-0.12, 0.12, -0.6, 0.5] },
  mail: { wide: [0.9, -0.34, 0.9, 0.8], tall: [0.74, -0.7, 1, 0.42], end: [0.92, 0.3, 0.2, 0.8], endTall: [0.74, 0.02, 0, 0.44] },
  sound: { wide: [0.02, -0.62, 1, 0.78], tall: [-0.74, -0.76, 1, 0.4], end: [0.86, -0.5, 1.2, 0.8], endTall: [0.72, -0.66, 1, 0.42] },
  weather: { wide: [0.46, 0.76, -1, 0.95], tall: [0.02, 0.0, -1, 0.44], end: [0.66, 0.7, -1, 0.95], endTall: [0.36, 0.14, -1, 0.48] },
  calc: { wide: [0.62, -0.78, 1.1, 0.66], tall: [0.2, -0.9, 1.2, 0.36], end: [0.1, -0.5, 1.2, 0.72], endTall: [-0.72, -0.62, 1, 0.4] },
  folder: { wide: [0.95, 0.12, -1.6, 0.8], tall: [2, 0, 0, 0.4], end: [0.5, -0.82, 1.2, 0.7], endTall: [2, 0, 0, 0.4] }
}

interface Body {
  name: Thing
  group: Group
  at: Vector3
  speed: Vector3
  spin: Vector3
  turn: Vector3
  size: number
  growth: number
  phase: number
}

const TAIL = 110
/** The path of a signed "Close Notepad", rounded and laid out in time from left to right. */
const SIGN = calm(calm(traces['close-notepad'].trace))

/** The middle of that path. */
const MID = [0, 1].map((axis) => (Math.min(...SIGN.map((p) => p[axis]!)) + Math.max(...SIGN.map((p) => p[axis]!))) / 2)

export interface World3d {
  /** 0 is the first part of the page and 5 the last. */
  place(part: number): void
  show(s: Show): void
  /** The apps that stand next to the computer in the parts where it works. */
  stand(things: readonly Thing[]): void
  /** A short push, for something that did not work. */
  nudge(): void
  setMotion(on: boolean): void
  end(): void
}

export function createWorld(canvas: HTMLCanvasElement, motion: boolean): World3d {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const room = new PMREMGenerator(renderer)
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.5
  const camera = new PerspectiveCamera(28, 1, 1, 60)
  camera.position.z = 16
  scene.add(new HemisphereLight(color('toy-white'), color('toy-mid'), 0.9))
  const sun = new DirectionalLight(color('toy-white'), 1.55)
  sun.position.set(-5, 9, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 7
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 30 })
  scene.add(sun)

  const pc = makeComputer()
  /** Turns around the middle of the open computer. */
  const inner = new Group()
  pc.all.position.set(0, -1.25, -0.9)
  inner.add(pc.all)
  const ground = new Mesh(new PlaneGeometry(7.6, 5.6), new MeshBasicMaterial({ color: color('blue-deep'), alphaMap: softSpot(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.34 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -1.62, 0.7)
  inner.add(ground)
  const rig = new Group()
  rig.add(inner)
  scene.add(rig)
  const trail = makeCord(TAIL * 4, 'toy-mid')
  const sign = makeCord(SIGN.length * 3, 'toy-deep')
  scene.add(trail.mesh)
  rig.add(sign.mesh)

  const bodies: Body[] = THINGS.map((name, i) => {
    const group = makeThing(name)
    scene.add(group)
    return { name, group, at: new Vector3(), speed: new Vector3(), spin: new Vector3(), turn: new Vector3(((i * 37) % 10) / 14 - 0.35, ((i * 53) % 10) / 10 - 0.5, ((i * 71) % 10) / 16 - 0.3), size: 0, growth: 0, phase: i * 1.7 }
  })
  const rest = bodies.map((b) => b.turn.clone())

  let [halfW, halfH] = [1, 1]
  /** The width that the sizes go by. A short, narrow window has less room than its width says. */
  let reach = 1
  let tall = false
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.75))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z
    halfW = halfH * camera.aspect
    tall = w / h < 0.95
    reach = tall ? Math.min(halfW, halfH * 0.5) : halfW
  }

  let goal = 0
  let part = 0
  let standing: readonly Thing[] = []
  let shown = ''
  const pointer = { x: 0, y: 0, seen: -9, world: new Vector3(), last: new Vector3() }
  let held: Body | null = null
  const grip = new Vector3()

  const target = new Vector3()
  const screenAt = new Vector3()
  const now3 = { pose: { ...WIDE[0]! } }
  function poseAt(p: number): Pose {
    const list = tall ? TALL : WIDE
    const i = Math.min(list.length - 2, Math.floor(p))
    const t = smooth(clamp((p - i - 0.12) / 0.76))
    const [a, b] = [list[i]!, list[i + 1]!]
    return Object.fromEntries(Object.entries(a).map(([k, v]) => [k, mix(v, b[k as keyof Pose], t)])) as unknown as Pose
  }

  /** Where a thing wants to be, and how large. */
  function wish(b: Body, i: number): number {
    // They come out of the screen one after the other.
    if (opened < 0.55 + i * 0.06) {
      target.copy(screenAt)
      return 0
    }
    const last = part > 4.5
    if (part < 0.5 || last) {
      const s = AROUND[b.name]
      const [x, y, z, size] = last ? (tall ? s.endTall : s.end) : tall ? s.tall : s.wide
      target.set(x * (tall ? reach : halfW), y * halfH, z)
      return size * (tall ? reach / (halfH * 0.46) : clamp(halfW / 6.2, 0.7, 1.15))
    }
    const place = standing.indexOf(b.name)
    if (place < 0) {
      target.copy(screenAt)
      return 0
    }
    const k = rig.scale.x
    target.set(rig.position.x + (b.name === 'note' ? -2.3 : 1.3) * k, rig.position.y + (b.name === 'note' ? -0.75 : 1.25) * k, 2.1 * k)
    return (b.name === 'note' ? 0.86 : 0.9) * k
  }

  function poseNow(): void {
    const p = poseAt(part)
    inner.rotation.set(p.tip, p.turn, 0)
    rig.position.set(p.x * halfW, p.y * halfH, 0)
    rig.scale.setScalar((p.wide * reach * 2) / pc.width)
    rig.updateMatrixWorld(true)
    pc.screen.getWorldPosition(screenAt)
    head.copy(screenAt)
  }

  const points: Vector3[] = []
  const head = new Vector3(0, 0, 1)
  const strip = SIGN.flatMap(() => [new Vector3(), new Vector3(), new Vector3()])

  let clock = 0
  let alive = motion
  /** The computer opens once, when the page does. */
  let opened = motion ? 0 : 1
  function step(dt: number, jump: boolean): void {
    clock += dt
    opened = jump ? 1 : clamp(opened + dt / 1.1)
    part = jump ? goal : ease(part, goal, 0.14, dt)
    const p = (now3.pose = poseAt(part))
    const k = (p.wide * reach * 2) / pc.width
    rig.scale.setScalar(k)
    const float = alive ? Math.sin(clock * 0.9) * 0.05 : 0
    rig.position.set(p.x * halfW, p.y * halfH + float, 0)
    const [lookX, lookY] = alive && clock - pointer.seen < 4 ? [pointer.x, pointer.y] : [0, 0]
    inner.rotation.x = jump ? p.tip : ease(inner.rotation.x, p.tip - lookY * 0.07, 0.2, dt)
    inner.rotation.y = jump ? p.turn : ease(inner.rotation.y, p.turn + lookX * 0.14, 0.2, dt)
    pc.lid.rotation.x = mix(Math.PI / 2 - 0.02, -0.16, p.lid * smooth(opened))
    rig.updateMatrixWorld(true)
    pc.screen.getWorldPosition(screenAt)

    // The apps hang on soft springs. The pointer pushes them away.
    bodies.forEach((b, i) => {
      const size = wish(b, i)
      if (jump) {
        b.at.copy(target)
        b.size = size
        b.speed.set(0, 0, 0)
        b.turn.copy(rest[i]!)
      } else {
        if (b === held) target.copy(pointer.world).add(grip)
        else target.y += Math.sin(clock * 1.1 + b.phase) * 0.09
        const pull = b === held ? 160 : size === 0 ? 70 : 38
        const drag = b === held ? 20 : size === 0 ? 14 : 5.6
        b.speed.addScaledVector(target.sub(b.at), pull * dt).multiplyScalar(Math.exp(-drag * dt))
        if (b !== held && clock - pointer.seen < 0.2 && b.size > 0.2) {
          const [dx, dy] = [b.at.x - pointer.world.x, b.at.y - pointer.world.y]
          const d = Math.hypot(dx, dy)
          const near = 1.15 * b.size
          if (d < near) {
            const push = (1 - d / near) * 60 * dt
            b.speed.x += (dx / (d || 1)) * push
            b.speed.y += (dy / (d || 1)) * push
            b.spin.y += dx * push * 0.5
            b.spin.x -= dy * push * 0.5
          }
        }
        b.at.addScaledVector(b.speed, dt)
        b.growth += (size - b.size) * 170 * dt
        b.growth *= Math.exp(-(size === 0 ? 24 : 13) * dt)
        b.size = Math.max(0, b.size + b.growth * dt)
        b.spin.addScaledVector(target.copy(rest[i]!).sub(b.turn), 16 * dt).multiplyScalar(Math.exp(-3 * dt))
        b.turn.addScaledVector(b.spin, dt)
      }
      b.group.visible = b.size > 0.02
      if (b.name === 'sound') for (const c of b.group.children) if (c.name === 'cone') c.scale.z = 0.4 + (standing.includes('sound') && part > 3.5 && alive ? Math.max(0, Math.sin(clock * 14)) * 0.5 : 0)
      b.group.position.copy(b.at)
      b.group.scale.setScalar(Math.max(0.001, b.size))
      b.group.rotation.set(b.turn.x - b.speed.y * 0.03, b.turn.y + b.speed.x * 0.05, b.turn.z - b.speed.x * 0.03)
    })

    // The ribbon follows the pointer through the air. Without one it goes around the computer.
    const loose = 1 - smooth(clamp((part - 0.1) / 0.5)) + smooth(clamp((part - 4.5) / 0.4))
    const free = clock - pointer.seen > 2.2
    const a = clock * 1.15
    target.set(rig.position.x + Math.cos(a) * 3.1 * k, rig.position.y + (0.35 + Math.sin(a * 2) * 0.62) * k, Math.sin(a) * 2.6 * k + 0.4)
    if (!free) target.copy(pointer.world).setZ(1.2 + Math.sin(clock * 2.4) * 1.1)
    if (jump) {
      points.length = 0
      for (let i = 0; i < TAIL; i++) {
        const b = 0.6 + (i / TAIL) * 4.4
        points.push(new Vector3(rig.position.x + Math.cos(b) * 3.1 * k, rig.position.y + (0.35 + Math.sin(b * 2) * 0.62) * k, Math.sin(b) * 2.6 * k + 0.4))
      }
    } else {
      head.lerp(target, 1 - Math.exp(-dt / (free ? 0.2 : 0.07)))
      points.push(points.length < TAIL ? head.clone() : points.shift()!.copy(head))
    }
    if (loose > 0.001) trail.draw(rounder(rounder(points)), 0.2 * k * loose)
    else trail.mesh.visible = false

    // The path of a real signed sentence, drawn while the visitor scrolls. Then the webcam takes it in.
    const drawn = smooth(clamp((part - 0.55) / 0.75))
    const taken = smooth(clamp((part - 1.35) / 0.4))
    const n = Math.floor(drawn * (strip.length - 1))
    if (n > 3 && taken < 1) {
      inner.updateMatrix()
      for (let i = 0; i <= n; i++) {
        const f = i / 3
        const [q, r] = [SIGN[Math.min(SIGN.length - 1, Math.floor(f))]!, SIGN[Math.min(SIGN.length - 1, Math.ceil(f))]!]
        const far = clamp(taken * 2.4 - i / n)
        const v = strip[i]!.set((mix(q[0]!, r[0]!, f % 1) - MID[0]!) * 5 + (i / strip.length - 0.5) * 4.2, (MID[1]! - mix(q[1]!, r[1]!, f % 1)) * 7 + 0.35, 2.2 + Math.sin(i * 0.07) * 0.7)
        v.lerp(target.set(0, WEBCAM.y - 1.2, -0.75).applyMatrix4(inner.matrix), smooth(far))
      }
      sign.draw(strip.slice(0, n + 1), 0.2 * (1 - taken * 0.6))
    } else sign.mesh.visible = false
    pc.eye.scale.setScalar(1 + (part > 0.6 && part < 1.9 ? 0.7 + Math.sin(clock * 5) * 0.3 : 0))
    renderer.render(scene, camera)
  }

  let stop = (): void => undefined
  let queued = 0
  /** Without motion, one picture after each change. */
  const once = () => {
    if (alive) return
    cancelAnimationFrame(queued)
    queued = requestAnimationFrame(() => step(0, true))
  }
  const start = () => {
    stop()
    if (alive && !document.hidden) stop = onFrame((_, dt) => step(dt, false))
    else once()
  }

  const ray = new Raycaster()
  const flat = new Plane(new Vector3(0, 0, 1), -0.4)
  const spot = new Vector2()
  const aim = (e: PointerEvent) => {
    spot.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
    ray.setFromCamera(spot, camera)
    pointer.x = spot.x
    pointer.y = spot.y
    pointer.seen = clock
    ray.ray.intersectPlane(flat, pointer.world)
  }
  const under = (): Body | null => {
    const hit = ray.intersectObjects(bodies.filter((b) => b.group.visible).map((b) => b.group))[0]
    let g = hit?.object ?? null
    while (g && !bodies.some((b) => b.group === g)) g = g.parent
    return bodies.find((b) => b.group === g) ?? null
  }
  const onPage = (e: PointerEvent) => !(e.target as Element).closest('a, button, input, header, footer')
  const move = (e: PointerEvent) => {
    if (!alive || e.pointerType === 'touch') return
    aim(e)
    if (!held) document.documentElement.toggleAttribute('data-grab', onPage(e) && under() !== null)
  }
  const down = (e: PointerEvent) => {
    if (!alive || e.button || !onPage(e)) return
    aim(e)
    const b = under()
    if (!b) return
    if (e.pointerType === 'touch') {
      // A finger also scrolls, so a tap gives a push and does not hold on.
      b.speed.set((b.at.x - pointer.world.x) * 9, 5, 3)
      b.spin.set(3, 9, 1)
      pointer.seen = -9
      return
    }
    e.preventDefault()
    held = b
    grip.subVectors(b.at, pointer.world)
    document.documentElement.setAttribute('data-held', '')
  }
  const up = () => {
    if (held) held.spin.set(-held.speed.y * 0.5, held.speed.x * 0.6, 0)
    held = null
    document.documentElement.removeAttribute('data-held')
  }
  addEventListener('pointermove', move, { passive: true })
  addEventListener('pointerdown', down)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', up)
  document.addEventListener('visibilitychange', start)
  const watch = new ResizeObserver(() => {
    resize()
    if (!alive) once()
  })
  watch.observe(canvas)
  resize()
  drawScreen(pc.paper, { kind: 'rest', text: '' })
  pc.picture.needsUpdate = true
  if (!motion) step(0, true)
  else {
    poseNow()
    for (const b of bodies) b.at.copy(screenAt)
  }
  start()

  return {
    place(p) {
      goal = clamp(p, 0, WIDE.length - 1)
      once()
    },
    show(s) {
      const key = JSON.stringify(s)
      if (key === shown) return
      shown = key
      drawScreen(pc.paper, s)
      pc.picture.needsUpdate = true
      once()
    },
    stand(things) {
      standing = things
      once()
    },
    nudge() {
      for (const b of bodies) if (standing.includes(b.name)) (b.speed.set(4, 3, 0), b.spin.set(0, 7, 3))
    },
    setMotion(on) {
      alive = on
      document.documentElement.removeAttribute('data-grab')
      start()
    },
    end() {
      stop()
      cancelAnimationFrame(queued)
      watch.disconnect()
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      document.removeEventListener('visibilitychange', start)
      up()
      room.dispose()
      renderer.dispose()
    }
  }
}
