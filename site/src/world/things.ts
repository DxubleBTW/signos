import { BoxGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, type BufferGeometry, type Material } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { color } from '../draw/canvas'

/** The computer and the apps around it, built from simple solids. Colors come from tokens.css. */

export const THINGS = ['note', 'web', 'mail', 'sound', 'weather', 'calc', 'folder'] as const
export type Thing = (typeof THINGS)[number]

const paint = new Map<string, Material>()
/** Smooth, slightly shiny plastic. */
function plastic(name: string): Material {
  if (!paint.has(name)) paint.set(name, new MeshPhysicalMaterial({ color: color(name), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 }))
  return paint.get(name)!
}
function part(to: Group, shape: BufferGeometry, name: string, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(shape, plastic(name))
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  to.add(m)
  return m
}
const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 5, Math.min(r, d / 2 - 0.001, h / 2 - 0.001))
const solid = (s: Shape, depth: number, bevel = 0.05) => new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, -depth / 2)

const MAKE: Record<Thing, (g: Group) => void> = {
  note(g) {
    part(g, box(1.3, 1.6, 0.26, 0.12), 'toy-white')
    part(g, box(1.3, 0.36, 0.3, 0.12), 'toy-sky', 0, 0.64)
    for (const x of [-0.4, 0, 0.4]) part(g, new CapsuleGeometry(0.05, 0.2, 4, 12), 'toy-deep', x, 0.84, 0.05)
    for (const [w, y] of [[0.86, 0.2], [0.86, -0.08], [0.52, -0.36]] as const) part(g, box(w, 0.1, 0.06, 0.03), 'toy-pale', (w - 0.86) / 2, y, 0.14)
  },
  web(g) {
    part(g, box(1.8, 1.3, 0.24, 0.13), 'toy-white')
    part(g, box(1.8, 0.32, 0.28, 0.13), 'toy-mid', 0, 0.49)
    for (const x of [-0.7, -0.52, -0.34]) part(g, new SphereGeometry(0.06, 16, 12), 'toy-white', x, 0.49, 0.13)
    const play = new Shape()
    play.moveTo(-0.2, -0.27)
    play.lineTo(0.3, 0)
    play.lineTo(-0.2, 0.27)
    play.closePath()
    part(g, solid(play, 0.1, 0.06), 'toy-deep', 0, -0.15, 0.16)
  },
  mail(g) {
    part(g, box(1.7, 1.15, 0.24, 0.12), 'toy-white')
    const flap = new Shape()
    flap.moveTo(-0.76, 0.5)
    flap.lineTo(0, -0.12)
    flap.lineTo(0.76, 0.5)
    flap.closePath()
    part(g, solid(flap, 0.04, 0.04), 'toy-sky', 0, 0, 0.14)
    part(g, new SphereGeometry(0.13, 20, 16), 'toy-deep', 0, -0.06, 0.2)
  },
  sound(g) {
    part(g, box(1.1, 1.5, 0.8, 0.2), 'toy-mid')
    for (const [r, y] of [[0.36, -0.24], [0.18, 0.42]] as const) {
      part(g, new TorusGeometry(r, 0.055, 14, 40), 'toy-white', 0, y, 0.4)
      const cone = part(g, new SphereGeometry(r * 0.72, 24, 16), 'toy-deep', 0, y, 0.36)
      cone.scale.z = 0.4
      cone.name = 'cone'
    }
  },
  weather(g) {
    part(g, new SphereGeometry(0.52, 32, 24), 'toy-sun', 0.42, 0.36, -0.2)
    for (const [r, x, y] of [[0.42, -0.42, -0.14], [0.54, 0.02, 0], [0.4, 0.5, -0.16]] as const) part(g, new SphereGeometry(r, 32, 24), 'toy-white', x, y, 0.1)
    part(g, new CapsuleGeometry(0.27, 0.95, 8, 20).rotateZ(Math.PI / 2), 'toy-white', 0.03, -0.32, 0.1)
  },
  calc(g) {
    part(g, box(1.1, 1.5, 0.26, 0.14), 'toy-deep')
    part(g, box(0.84, 0.34, 0.08, 0.04), 'toy-pale', 0, 0.45, 0.13)
    for (let i = 0; i < 9; i++) part(g, box(0.22, 0.22, 0.12, 0.05), i === 8 ? 'toy-sun' : 'toy-white', ((i % 3) - 1) * 0.31, 0.06 - Math.floor(i / 3) * 0.29, 0.15)
  },
  folder(g) {
    part(g, box(0.7, 0.4, 0.2, 0.09), 'toy-deep', -0.42, 0.46, -0.08)
    part(g, box(1.6, 1.1, 0.2, 0.1), 'toy-deep', 0, 0, -0.08)
    part(g, box(1.3, 0.8, 0.06, 0.03), 'toy-white', 0, 0.16, 0.05)
    part(g, box(1.6, 0.86, 0.16, 0.08), 'toy-sky', 0, -0.13, 0.14)
  }
}
export function makeThing(name: Thing): Group {
  const g = new Group()
  MAKE[name](g)
  g.name = name
  return g
}

/** The screen is a picture this large. */
export const SCREEN = { w: 1280, h: 800 }
/** Where the webcam is, from the hinge, on an open lid. */
export const WEBCAM = { y: 2.86, z: 0.08 }

export function makeComputer() {
  const all = new Group()
  const [W, D, H] = [4.6, 3.05, 3.02]
  part(all, box(W, 0.2, D, 0.1), 'toy-shell', 0, 0, D / 2)
  part(all, box(1.35, 0.03, 0.82, 0.012), 'toy-pale', 0, 0.1, D - 0.56)
  const keys = new InstancedMesh(box(0.27, 0.09, 0.27, 0.035), plastic('toy-sky'), 14 * 4)
  const at = new Matrix4()
  for (let i = 0; i < 56; i++) keys.setMatrixAt(i, at.makeTranslation(((i % 14) - 6.5) * 0.305, 0.12, 0.42 + Math.floor(i / 14) * 0.31))
  keys.castShadow = keys.receiveShadow = true
  all.add(keys)

  const lid = new Group()
  part(lid, box(W, H, 0.16, 0.08), 'toy-shell', 0, H / 2 + 0.04, 0)
  const paper = document.createElement('canvas')
  paper.width = SCREEN.w
  paper.height = SCREEN.h
  const picture = new CanvasTexture(paper)
  picture.colorSpace = SRGBColorSpace
  picture.anisotropy = 8
  // The picture has round corners of its own.
  const screen = new Mesh(new BoxGeometry(4.24, 2.65, 0.001), new MeshBasicMaterial({ map: picture, transparent: true, toneMapped: false }))
  screen.position.set(0, H / 2 + 0.0, 0.084)
  lid.add(screen)
  const eye = new Mesh(new CircleGeometry(0.035, 20), new MeshBasicMaterial({ color: color('toy-deep'), toneMapped: false }))
  eye.position.set(0, WEBCAM.y + 0.06, WEBCAM.z + 0.006)
  lid.add(eye)
  part(lid, new CylinderGeometry(0.09, 0.09, 3.4, 20).rotateZ(Math.PI / 2), 'toy-pale', 0, 0.02, -0.02)
  lid.position.set(0, 0.08, 0.04)
  all.add(lid)
  return { all, lid, screen, eye, paper, picture, width: W }
}
