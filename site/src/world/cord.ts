import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshPhysicalMaterial, Vector3 } from 'three'
import { color } from '../draw/canvas'
import { clamp } from '../draw/frame'

/** The blue line in 3D. The website and the video both draw with it. */

/** A round shadow with a soft edge. */
export function softSpot(): CanvasTexture {
  const paper = document.createElement('canvas')
  paper.width = paper.height = 256
  const ctx = paper.getContext('2d')!
  const light = ctx.createRadialGradient(128, 128, 10, 128, 128, 128)
  light.addColorStop(0, 'white')
  light.addColorStop(0.45, 'dimgray')
  light.addColorStop(1, 'black')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 256, 256)
  return new CanvasTexture(paper)
}

const ROUND = 10
/** A smooth cord through a list of points. It is written again for every picture. */
export function makeCord(most: number, tip: string) {
  const shape = new BufferGeometry()
  const [spots, sides, tones] = [3, 3, 3].map((n) => new BufferAttribute(new Float32Array(most * ROUND * n), n)) as [BufferAttribute, BufferAttribute, BufferAttribute]
  shape.setAttribute('position', spots)
  shape.setAttribute('normal', sides)
  shape.setAttribute('color', tones)
  const faces: number[] = []
  for (let i = 0; i < most - 1; i++)
    for (let j = 0; j < ROUND; j++) {
      const [a, b] = [i * ROUND + j, i * ROUND + ((j + 1) % ROUND)]
      faces.push(a, b, a + ROUND, b, b + ROUND, a + ROUND)
    }
  shape.setIndex(faces)
  const mesh = new Mesh(shape, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.25 }))
  mesh.frustumCulled = false
  mesh.castShadow = true
  const [from, to] = [new Color(color('toy-sky')), new Color(color(tip))]
  const [along, side, up, out, tone] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Color()]
  return {
    mesh,
    draw(points: Vector3[], thick: number): void {
      const n = Math.min(points.length, most)
      mesh.visible = n > 2 && thick > 0.001
      if (!mesh.visible) return
      side.set(0.3, 0.9, 0.3)
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const p = points[i]!
        along.subVectors(points[Math.min(n - 1, i + 1)]!, points[Math.max(0, i - 1)]!)
        if (along.lengthSq() < 1e-9) along.set(1, 0, 0)
        along.normalize()
        // The frame turns as little as it can from point to point, so the cord never pinches.
        side.addScaledVector(along, -side.dot(along))
        if (side.lengthSq() < 1e-6) side.set(along.y, -along.x, 0.01)
        side.normalize()
        up.crossVectors(along, side)
        // Thin where it began, round at the tip.
        const r = (thick / 2) * Math.sqrt(clamp(t * 1.6)) * Math.sqrt(clamp((1 - t) * n * 0.16 + 0.02))
        tone.copy(from).lerp(to, t)
        for (let j = 0; j < ROUND; j++) {
          const a = (j / ROUND) * Math.PI * 2
          out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
          const k = i * ROUND + j
          spots.setXYZ(k, p.x + out.x * r, p.y + out.y * r, p.z + out.z * r)
          sides.setXYZ(k, out.x, out.y, out.z)
          tones.setXYZ(k, tone.r, tone.g, tone.b)
        }
      }
      shape.setDrawRange(0, (n - 1) * ROUND * 6)
      spots.needsUpdate = sides.needsUpdate = tones.needsUpdate = true
    }
  }
}

/** Cuts every corner of a line, so a quick mouse still leaves a round one. */
export function rounder(line: Vector3[]): Vector3[] {
  const all = [line[0]!]
  for (let i = 0; i < line.length - 1; i++) all.push(line[i]!.clone().lerp(line[i + 1]!, 0.25), line[i]!.clone().lerp(line[i + 1]!, 0.75))
  return all.slice(0, -1)
}
