import type { Action, InterpretedBy } from '@shared/actions'

/** Window titles where typed text could become a command. */
const COMMAND_WINDOWS =
  /powershell|command prompt|\bcmd(?:\.exe)?\b|\bterminal\b|^run$|\bbash\b|\bzsh\b|mingw|\bwsl\b|ubuntu|debian|\bssh\b|putty|registry editor|^[^\s@]+@[^\s:]+:/i

export interface SafetyContext {
  by: InterpretedBy
  targetWindow: string | null
}

export interface Assessment {
  needsYes: boolean
  warnings: string[]
}

/** Decides from the action alone. Nothing the model says can lower the bar. */
export function assess(action: Action, ctx: SafetyContext): Assessment {
  const warnings: string[] = []

  if (action.type === 'close_window') warnings.push('Unsaved work in this window may be lost.')
  if (action.type === 'press_key' && action.key === 'enter') warnings.push('Enter may send a message or submit a form.')
  if (action.type === 'press_key' && action.key === 'save') warnings.push('Saving may replace the older version of the file.')

  if (action.type === 'type_text' || (action.type === 'press_key' && action.key === 'paste')) {
    const target = ctx.targetWindow?.trim()
    if (!target) warnings.push('SignOS cannot tell which window this will go to.')
    else if (COMMAND_WINDOWS.test(target)) warnings.push('This window runs commands. Check the text first.')
  }

  if (ctx.by === 'claude') warnings.push('This is a best guess from your sentence. Check that it is what you meant.')

  return { needsYes: warnings.length > 0, warnings }
}
