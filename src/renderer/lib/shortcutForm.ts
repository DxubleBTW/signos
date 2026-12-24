import type { z } from 'zod'
import type { Action, ActionType, Folder, KeyCommand, SearchPlace, SettingsPage } from '@shared/actions'
import { ShortcutSchema, type Shortcut } from '@shared/settings'
import { plain } from '@engine/text'

/** Every field the shortcut editor can show. Only the ones for the chosen action type are used. */
export interface ShortcutForm {
  id: string
  phrase: string
  type: ActionType
  app: string
  site: string
  query: string
  text: string
  target: string
  change: 'up' | 'down' | 'mute' | 'unmute'
  level: string
  name: string
  to: string
  subject: string
  body: string
  key: KeyCommand
  /** Empty is the whole web. */
  place: SearchPlace | ''
  page: SettingsPage
  folder: Folder
}

export type FormField = Exclude<keyof ShortcutForm, 'id'>

/** Which fields belong to each action type, in the order they are shown. */
export const FIELDS_FOR: Record<ActionType, FormField[]> = {
  open_app: ['app'],
  open_website: ['site'],
  web_search: ['query', 'place'],
  type_text: ['text'],
  switch_window: ['target'],
  close_window: ['target'],
  volume: ['change'],
  set_volume: ['level'],
  open_file: ['name'],
  draft_email: ['to', 'subject', 'body'],
  press_key: ['key'],
  click: ['name'],
  open_settings: ['page'],
  open_folder: ['folder'],
  undo: []
}

/** Fields the user may leave empty. */
export const OPTIONAL_FIELDS: Partial<Record<ActionType, FormField[]>> = {
  close_window: ['target'],
  draft_email: ['to', 'subject', 'body']
}

export function emptyForm(id: string): ShortcutForm {
  return {
    id,
    phrase: '',
    type: 'open_app',
    app: '',
    site: '',
    query: '',
    text: '',
    target: '',
    change: 'up',
    level: '50',
    name: '',
    to: '',
    subject: '',
    body: '',
    key: 'copy',
    place: '',
    page: 'wifi',
    folder: 'downloads'
  }
}

export function formFromShortcut(s: Shortcut): ShortcutForm {
  const form = emptyForm(s.id)
  form.phrase = s.phrase
  const a = s.action
  form.type = a.type
  switch (a.type) {
    case 'open_app':
      form.app = a.app
      break
    case 'open_website':
      form.site = a.site
      break
    case 'web_search':
      form.query = a.query
      form.place = a.place ?? ''
      break
    case 'type_text':
      form.text = a.text
      break
    case 'switch_window':
      form.target = a.target
      break
    case 'close_window':
      form.target = a.target ?? ''
      break
    case 'volume':
      form.change = a.change
      break
    case 'set_volume':
      form.level = String(a.level)
      break
    case 'open_file':
      form.name = a.name
      break
    case 'draft_email':
      form.to = a.to ?? ''
      form.subject = a.subject ?? ''
      form.body = a.body ?? ''
      break
    case 'press_key':
      form.key = a.key
      break
    case 'click':
      form.name = a.name
      break
    case 'open_settings':
      form.page = a.page
      break
    case 'open_folder':
      form.folder = a.folder
      break
    case 'undo':
      break
  }
  return form
}

/** Builds the raw action from the form. It is not checked yet; `validateShortcut` does that. */
export function formToAction(form: ShortcutForm): Record<string, unknown> {
  const optional = (value: string): string | undefined => (value.trim() === '' ? undefined : value)
  const withoutUndefined = (o: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

  switch (form.type) {
    case 'open_app':
      return { type: 'open_app', app: form.app }
    case 'open_website':
      return { type: 'open_website', site: form.site }
    case 'web_search':
      return withoutUndefined({ type: 'web_search', query: form.query, place: form.place || undefined })
    case 'type_text':
      return { type: 'type_text', text: form.text }
    case 'switch_window':
      return { type: 'switch_window', target: form.target }
    case 'close_window':
      return withoutUndefined({ type: 'close_window', target: optional(form.target) })
    case 'volume':
      return { type: 'volume', change: form.change }
    case 'set_volume': {
      const level = /^\s*\d+\s*$/.test(form.level) ? Number(form.level) : Number.NaN
      return { type: 'set_volume', level }
    }
    case 'open_file':
      return { type: 'open_file', name: form.name }
    case 'draft_email':
      return withoutUndefined({
        type: 'draft_email',
        to: optional(form.to),
        subject: optional(form.subject),
        body: optional(form.body)
      })
    case 'press_key':
      return { type: 'press_key', key: form.key }
    case 'click':
      return { type: 'click', name: form.name }
    case 'open_settings':
      return { type: 'open_settings', page: form.page }
    case 'open_folder':
      return { type: 'open_folder', folder: form.folder }
    case 'undo':
      return { type: 'undo' }
  }
}

/** The same way the engine matches phrases, so two shortcuts can never answer to the same words. */
export const normalizePhrase = plain

export type FieldErrors = Partial<Record<FormField, string>>

export type ValidationResult = { ok: true; shortcut: Shortcut } | { ok: false; errors: FieldErrors }

function messageFor(issue: z.core.$ZodIssue, field: FormField): string {
  if (field === 'level') return 'Use a whole number from 0 to 100.'
  switch (issue.code) {
    case 'too_small':
      if (field === 'phrase') return 'Use at least 2 letters.'
      return 'Fill this in.'
    case 'too_big':
      return `Use ${String(issue.maximum)} characters or fewer.`
    case 'custom':
      return field === 'body' ? 'Remove tabs and other hidden characters.' : 'Keep it on one line. Remove line breaks and tabs.'
    case 'invalid_value':
      return 'Pick one of the choices.'
    default:
      return 'Check this field.'
  }
}

/** Checks the form with `ShortcutSchema` and a duplicate phrase check. */
export function validateShortcut(form: ShortcutForm, existing: Shortcut[]): ValidationResult {
  const candidate = { id: form.id, phrase: form.phrase, action: formToAction(form) }
  const parsed = ShortcutSchema.safeParse(candidate)
  const errors: FieldErrors = {}

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [first, second] = issue.path
      let field: FormField | null = null
      if (first === 'phrase') field = 'phrase'
      else if (first === 'action' && typeof second === 'string' && second !== 'type') field = second as FormField
      else if (first === 'action') field = 'type'
      if (field && !errors[field]) errors[field] = messageFor(issue, field)
    }
    if (Object.keys(errors).length === 0) errors.type = 'Check this shortcut.'
  }

  const phrase = normalizePhrase(form.phrase)
  if (!errors.phrase && phrase !== '' && existing.some((s) => s.id !== form.id && normalizePhrase(s.phrase) === phrase)) {
    errors.phrase = 'You already have a shortcut with these words.'
  }

  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors }
  return { ok: true, shortcut: parsed.data }
}

/** The action from a valid shortcut, typed. Handy for tests and previews. */
export function actionOf(result: ValidationResult): Action | null {
  return result.ok ? result.shortcut.action : null
}
