import { CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, type BufferGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { makeThing } from '../../../site/src/world/things'
import { color } from '../../../site/src/draw/canvas'

/** Things that only the film needs, in the same plastic as the website's computer. */
const plastic = (name: string) => new MeshPhysicalMaterial({ color: color(name), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 })
function part(to: Group, shape: BufferGeometry, name: string, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(shape, plastic(name))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  to.add(m)
  return m
}
function letter(text: string): Mesh {
  const paper = document.createElement('canvas')
  paper.width = paper.height = 256
  const ctx = paper.getContext('2d')!
  ctx.fillStyle = color('ink')
  ctx.font = `650 170px ${color('font-display')}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 128, 140)
  const map = new CanvasTexture(paper)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return new Mesh(new PlaneGeometry(0.8, 0.8), new MeshBasicMaterial({ map, transparent: true, toneMapped: false }))
}

export function makeKey(): Group {
  const g = new Group()
  part(g, new RoundedBoxGeometry(1.5, 1.5, 0.42, 6, 0.16), 'toy-sky')
  part(g, new RoundedBoxGeometry(1.2, 1.2, 0.34, 6, 0.16), 'toy-white', 0, 0.05, 0.2)
  const a = letter('A')
  a.position.set(0, 0.05, 0.375)
  g.add(a)
  return g
}
export function makeMouse(): Group {
  const g = new Group()
  part(g, new SphereGeometry(0.8, 48, 32), 'toy-white').scale.set(0.82, 1.18, 0.5)
  part(g, new CapsuleGeometry(0.075, 0.2, 6, 16), 'toy-deep', 0, 0.42, 0.37)
  part(g, new CapsuleGeometry(0.012, 0.62, 4, 8), 'toy-sky', 0, 0.5, 0.345).rotation.x = -0.32
  return g
}
export function makeMic(): Group {
  const g = new Group()
  part(g, new CapsuleGeometry(0.36, 0.62, 10, 32), 'toy-mid', 0, 0.36)
  for (const y of [0.16, 0.36, 0.56]) part(g, new TorusGeometry(0.362, 0.022, 8, 48), 'toy-white', 0, y).rotation.x = Math.PI / 2
  part(g, new TorusGeometry(0.58, 0.06, 12, 40, Math.PI), 'toy-white', 0, 0.2).rotation.z = Math.PI
  part(g, new CylinderGeometry(0.06, 0.06, 0.4, 16), 'toy-white', 0, -0.56)
  part(g, new CylinderGeometry(0.42, 0.46, 0.12, 40), 'toy-white', 0, -0.8)
  return g
}

/** The weather without its sun, for a service on the internet. */
export function makeCloud(): Group {
  const g = makeThing('weather')
  g.remove(g.children[0]!)
  return g
}

/** Many of one thing. Each has its own color between white and the blue it turns into. */
export interface Many {
  group: Group
  each: { mesh: Mesh; paint(blue: number, name: string): void }[]
}
function many(shape: BufferGeometry, n: number): Many {
  const group = new Group()
  const plain = new Color(color('toy-white'))
  const goal = new Color()
  const each = Array.from({ length: n }, () => {
    const mesh = part(group, shape, 'toy-white')
    const paint = (blue: number, name: string) => void (mesh.material as MeshPhysicalMaterial).color.copy(plain).lerp(goal.set(color(name)), blue)
    return { mesh, paint }
  })
  return { group, each }
}
export const makeBalls = (n: number) => many(new SphereGeometry(0.42, 40, 28), n)
export const makeKeys = (n: number) => many(new RoundedBoxGeometry(0.72, 0.72, 0.4, 5, 0.13), n)
