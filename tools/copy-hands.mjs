// Puts the hand tracking code and model next to the pages. Runs before every build.
import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const to = join(root, 'src', 'renderer', 'public', 'hands')
const wasm = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
mkdirSync(to, { recursive: true })
for (const name of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) copyFileSync(join(wasm, name), join(to, name))
copyFileSync(join(root, 'resources', 'models', 'hand_landmarker.task'), join(to, 'hand_landmarker.task'))
