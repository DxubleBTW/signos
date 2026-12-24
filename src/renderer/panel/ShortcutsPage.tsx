import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { FOLDERS, KEY_COMMANDS, SEARCH_PLACES, SETTINGS_PAGES, type ActionType } from '@shared/actions'
import type { Settings, Shortcut } from '@shared/settings'
import { ACTION_LABELS, FOLDER_LABELS, KEY_LABELS, PAGE_LABELS, PLACE_LABELS, VOLUME_LABELS, describeAction } from '../lib/describe'
import {
  FIELDS_FOR,
  OPTIONAL_FIELDS,
  emptyForm,
  formFromShortcut,
  validateShortcut,
  type FieldErrors,
  type FormField,
  type ShortcutForm
} from '../lib/shortcutForm'
import type { SaveFn } from './Panel'

const MAX = 50

const FIELD_LABELS: Partial<Record<FormField, string>> = {
  app: 'App name',
  site: 'Website',
  query: 'Search for',
  text: 'Text to type',
  target: 'Window name',
  change: 'Volume',
  level: 'Volume level, 0 to 100',
  name: 'File name',
  to: 'To',
  subject: 'Subject',
  body: 'Message',
  key: 'Key',
  place: 'Where to search',
  page: 'Settings page',
  folder: 'Folder'
}

const FIELD_HINTS: Partial<Record<FormField, string>> = {
  site: 'For example youtube.com. SignOS only opens https websites.',
  text: 'One line. SignOS never presses Enter after typing.',
  target: 'Part of the window title is enough, for example Notepad.',
  name: 'SignOS looks in Desktop, Documents, Downloads, Pictures, Videos and Music. It never opens programs.',
  body: 'SignOS only makes a draft. You send it yourself.'
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function Editor({
  initial,
  existing,
  apps,
  onSave,
  onCancel
}: {
  initial: ShortcutForm
  existing: Shortcut[]
  apps: string[]
  onSave: (s: Shortcut) => Promise<string | null>
  onCancel: () => void
}) {
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saveProblem, setSaveProblem] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const id = useId()
  const isNew = !existing.some((s) => s.id === initial.id)

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }, [])

  const set = <K extends keyof ShortcutForm>(key: K, value: ShortcutForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key as FormField]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const draft = validateShortcut(form, existing)
  const ready = draft.ok ? draft.shortcut : null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const result = validateShortcut(form, existing)
    if (!result.ok) {
      setErrors(result.errors)
      // Focus the first field with a problem.
      const order: FormField[] = ['phrase', 'type', ...FIELDS_FOR[form.type]]
      const first = order.find((f) => result.errors[f])
      if (first) document.getElementById(`${id}-${first}`)?.focus()
      return
    }
    setErrors({})
    const problem = await onSave(result.shortcut)
    setSaveProblem(problem)
  }

  const fieldProps = (field: FormField) => ({
    id: `${id}-${field}`,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby':
      [FIELD_HINTS[field] ? `${id}-${field}-hint` : null, errors[field] ? `${id}-${field}-error` : null]
        .filter(Boolean)
        .join(' ') || undefined
  })

  const hint = (field: FormField) => (form.type === 'click' && field === 'name' ? 'The name you see on the screen, for example Send. SignOS asks before it presses.' : FIELD_HINTS[field])
  const below = (field: FormField) => (
    <>
      {errors[field] && (
        <p id={`${id}-${field}-error`} className="error">
          {errors[field]}
        </p>
      )}
      {hint(field) && (
        <p id={`${id}-${field}-hint`} className="hint">
          {hint(field)}
        </p>
      )}
    </>
  )

  const optional = (field: FormField) => OPTIONAL_FIELDS[form.type]?.includes(field)

  const renderField = (field: FormField) => {
    const label = (
      <label htmlFor={`${id}-${field}`}>
        {form.type === 'click' && field === 'name' ? 'Name of the button or link' : FIELD_LABELS[field]}
        {optional(field) && <span className="muted"> (you can leave this empty)</span>}
      </label>
    )
    switch (field) {
      case 'change':
        return (
          <div className="field" key={field}>
            {label}
            <select {...fieldProps(field)} className="narrow" value={form.change} onChange={(e) => set('change', e.target.value as ShortcutForm['change'])}>
              {(Object.keys(VOLUME_LABELS) as (keyof typeof VOLUME_LABELS)[]).map((k) => (
                <option key={k} value={k}>
                  {VOLUME_LABELS[k]}
                </option>
              ))}
            </select>
            {below(field)}
          </div>
        )
      case 'key':
        return (
          <div className="field" key={field}>
            {label}
            <select {...fieldProps(field)} className="narrow" value={form.key} onChange={(e) => set('key', e.target.value as ShortcutForm['key'])}>
              {KEY_COMMANDS.map((k) => (
                <option key={k} value={k}>
                  {KEY_LABELS[k]}
                </option>
              ))}
            </select>
            {below(field)}
          </div>
        )
      case 'place':
      case 'page':
      case 'folder': {
        const choices: [string, string][] =
          field === 'place'
            ? [['', 'The whole web'], ...SEARCH_PLACES.map((p): [string, string] => [p, PLACE_LABELS[p]])]
            : field === 'page'
              ? SETTINGS_PAGES.map((p) => [p, PAGE_LABELS[p]])
              : FOLDERS.map((f) => [f, FOLDER_LABELS[f]])
        return (
          <div className="field" key={field}>
            {label}
            <select {...fieldProps(field)} className="narrow" value={form[field]} onChange={(e) => set(field, e.target.value as never)}>
              {choices.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
            {below(field)}
          </div>
        )
      }
      case 'level':
        return (
          <div className="field" key={field}>
            {label}
            <input
              {...fieldProps(field)}
              className="narrow"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={form.level}
              onChange={(e) => set('level', e.target.value)}
            />
            {below(field)}
          </div>
        )
      case 'body':
        return (
          <div className="field" key={field}>
            {label}
            <textarea {...fieldProps(field)} rows={4} value={form.body} onChange={(e) => set('body', e.target.value)} />
            {below(field)}
          </div>
        )
      default: {
        const key = field as 'app' | 'site' | 'query' | 'text' | 'target' | 'name' | 'to' | 'subject'
        return (
          <div className="field" key={field}>
            {label}
            <input
              {...fieldProps(field)}
              type="text"
              autoComplete="off"
              list={field === 'app' && apps.length > 0 ? `${id}-apps` : undefined}
              value={form[key]}
              onChange={(e) => set(key, e.target.value)}
            />
            {field === 'app' && (
              <datalist id={`${id}-apps`}>
                {apps.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            )}
            {below(field)}
          </div>
        )
      }
    }
  }

  return (
    <form ref={formRef} className="editor stack" onSubmit={(e) => void submit(e)} noValidate aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{isNew ? 'New shortcut' : 'Change this shortcut'}</h2>
      <div className="sentence">
        <label htmlFor={`${id}-phrase`}>When I sign</label>
        <input
          {...fieldProps('phrase')}
          aria-describedby={[`${id}-phrase-hint`, errors.phrase ? `${id}-phrase-error` : null].filter(Boolean).join(' ')}
          type="text"
          autoComplete="off"
          maxLength={80}
          placeholder="start work"
          value={form.phrase}
          onChange={(e) => set('phrase', e.target.value)}
        />
        <label htmlFor={`${id}-type`}>SignOS should</label>
        <select {...fieldProps('type')} value={form.type} onChange={(e) => set('type', e.target.value as ActionType)}>
          {(Object.keys(ACTION_LABELS) as ActionType[]).map((t) => (
            <option key={t} value={t}>
              {ACTION_LABELS[t].toLowerCase()}
            </option>
          ))}
        </select>
      </div>
      {errors.phrase && (
        <p id={`${id}-phrase-error`} className="error">
          {errors.phrase}
        </p>
      )}
      <p id={`${id}-phrase-hint`} className="muted">
        Use words that you sign together. Capital letters and punctuation do not matter.
      </p>
      {errors.type && <p className="error">{errors.type}</p>}
      {FIELDS_FOR[form.type].map(renderField)}
      <p className="preview" role="status">
        {ready ? `You sign "${ready.phrase}". SignOS shows "${describeAction(ready.action)}", and asks first if it is risky.` : 'Fill in the empty parts to see what your shortcut will do.'}
      </p>
      {saveProblem && (
        <p className="error" role="alert">
          {saveProblem}
        </p>
      )}
      <div className="row">
        <button type="submit" className="primary">
          Save shortcut
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

export function ShortcutsPage({ settings, save }: { settings: Settings; save: SaveFn }) {
  const [editing, setEditing] = useState<ShortcutForm | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [apps, setApps] = useState<string[]>([])
  const [note, setNote] = useState<string | null>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const shortcuts = settings.shortcuts

  useEffect(() => {
    void window.signos.listApps().then(setApps)
  }, [])

  const closeEditor = () => {
    setEditing(null)
    requestAnimationFrame(() => addRef.current?.focus())
  }

  const onSave = async (s: Shortcut): Promise<string | null> => {
    const exists = shortcuts.some((x) => x.id === s.id)
    const next = exists ? shortcuts.map((x) => (x.id === s.id ? s : x)) : [...shortcuts, s]
    const result = await save({ shortcuts: next })
    if (!result.ok) return result.message
    setNote(exists ? `Saved the shortcut "${s.phrase}".` : `Added the shortcut "${s.phrase}".`)
    closeEditor()
    return null
  }

  const tryOut = async (s: Shortcut) => {
    await window.signos.submitText(s.phrase)
    setNote(`SignOS is reading "${s.phrase}". Look at the bar at the bottom of your screen.`)
  }

  const remove = async (s: Shortcut) => {
    const result = await save({ shortcuts: shortcuts.filter((x) => x.id !== s.id) })
    setDeleting(null)
    setNote(result.ok ? `Deleted the shortcut "${s.phrase}".` : result.message)
    requestAnimationFrame(() => addRef.current?.focus())
  }

  return (
    <div className="stack page-sections">
      <section className="stack">
        <p>Pick your own words for something you do often.</p>
        {editing ? (
          <Editor
            initial={editing}
            existing={shortcuts}
            apps={apps}
            onSave={onSave}
            onCancel={closeEditor}
          />
        ) : (
          <div className="row">
            <button
              ref={addRef}
              type="button"
              className="primary"
              disabled={shortcuts.length >= MAX}
              onClick={() => {
                setNote(null)
                setEditing(emptyForm(newId()))
              }}
            >
              Add a shortcut
            </button>
            {shortcuts.length >= MAX && <p className="muted">You have {MAX} shortcuts. Delete one to add another.</p>}
          </div>
        )}
        <div role="status">{note && <p>{note}</p>}</div>
      </section>

      <section aria-labelledby="sc-list" className="stack">
        <h2 id="sc-list">Your shortcuts</h2>
        {shortcuts.length === 0 ? (
          <p>You have none yet. For example, "start work" could open Microsoft Teams.</p>
        ) : (
          <ul className="item-list">
            {shortcuts.map((s) => (
              <li key={s.id}>
                <div className="item-text">
                  <p className="item-title">"{s.phrase}"</p>
                  <p className="muted">{describeAction(s.action)}</p>
                </div>
                {deleting === s.id ? (
                  <div className="item-confirm">
                    <p>Delete this shortcut?</p>
                    <div className="row">
                      <button type="button" className="danger" onClick={() => void remove(s)}>
                        Delete<span className="sr-only"> "{s.phrase}"</span>
                      </button>
                      <button type="button" onClick={() => setDeleting(null)} autoFocus>
                        Keep it
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="row">
                    <button type="button" onClick={() => void tryOut(s)}>
                      Try it<span className="sr-only">: "{s.phrase}"</span>
                    </button>
                    <button
                      type="button"
                      disabled={editing !== null}
                      onClick={() => {
                        setNote(null)
                        setEditing(formFromShortcut(s))
                      }}
                    >
                      Change<span className="sr-only"> "{s.phrase}"</span>
                    </button>
                    <button type="button" disabled={editing !== null} onClick={() => setDeleting(s.id)}>
                      Delete<span className="sr-only"> "{s.phrase}"</span>
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
