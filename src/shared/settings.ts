import { z } from 'zod'
import { ActionSchema } from './actions'
import { LOOK_IDS } from './looks'

export const ShortcutSchema = z.strictObject({
  id: z.string().min(1).max(64),
  /** The words that trigger it, matched without case or punctuation. */
  phrase: z.string().trim().min(2).max(80),
  action: ActionSchema
})
export type Shortcut = z.infer<typeof ShortcutSchema>

export const AVATARS = ['default-female', 'default-male', 'v2-subject-3'] as const

export const SettingsSchema = z.object({
  /** Electron accelerator. Starts and stops listening from anywhere. */
  hotkey: z.string().min(1).max(60).default('Control+Alt+S'),
  /** Sign-Speak notices when signing starts and stops, so no key press is needed for each sentence. */
  handsFree: z.boolean().default(true),
  /** Seconds before an ordinary action runs by itself. 0 means always wait for Yes. */
  autoRunSeconds: z.number().int().min(0).max(30).default(5),
  avatarOn: z.boolean().default(true),
  avatarId: z.enum(AVATARS).default('default-female'),
  cameraId: z.string().max(300).nullable().default(null),
  /** Ask Claude about sentences the built-in rules do not understand. */
  useClaude: z.boolean().default(true),
  /** Send corrections to Sign-Speak. Off until the user turns it on. */
  sendFeedback: z.boolean().default(false),
  /** Remember on this PC how the user signs a sentence, after a Yes. */
  learnSigns: z.boolean().default(true),
  searchEngine: z.enum(['google', 'bing', 'duckduckgo']).default('google'),
  textSize: z.enum(['normal', 'large', 'largest']).default('normal'),
  /** The color theme. */
  theme: z.enum(LOOK_IDS).default('light'),
  /** A large camera picture above the bar, to check that the hands stay in it. */
  bigPicture: z.boolean().default(false),
  startWithWindows: z.boolean().default(false),
  onboardingDone: z.boolean().default(false),
  shortcuts: z.array(ShortcutSchema).max(50).default([])
})
export type Settings = z.infer<typeof SettingsSchema>
export const defaultSettings: Settings = SettingsSchema.parse({})
