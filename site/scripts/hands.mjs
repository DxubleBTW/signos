import { copyFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

/** Puts the hand tracker and its model in public/hands, so the page never loads them from another host. */
const site = resolve(import.meta.dirname, '..')
const out = resolve(site, 'public/hands')
mkdirSync(out, { recursive: true })
for (const file of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'])
  copyFileSync(resolve(site, 'node_modules/@mediapipe/tasks-vision/wasm', file), resolve(out, file))
copyFileSync(resolve(site, '../resources/models/hand_landmarker.task'), resolve(out, 'hand_landmarker.task'))
console.log('hand tracker copied to public/hands')
