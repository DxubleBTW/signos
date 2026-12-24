import type { Action, InterpretedBy } from '@shared/actions'

/** Window titles where typed text could become a command. */
const COMMAND_WINDOWS =
  /powershell|command prompt|\bcmd(?:\.exe)?\b|\bterminal\b|^run$|\bbash\b|\bzsh\b|mingw|\bwsl\b|ubuntu|debian|\bssh\b|putty|registry editor|^[^\s@]+@[^\s:]+:/i
/** The same by program name, because titles depend on the Windows language and can be changed by what runs inside. */
const COMMAND_PROGRAMS =
  /^(?:powershell(?:_ise)?|pwsh|cmd|windowsterminal|wt|conhost|openconsole|mintty|git-bash|bash|wsl|ubuntu\w*|debian|putty|kitty|plink|regedit|alacritty|wezterm-gui|conemu(?:64)?|hyper|tabby|mobaxterm|securecrt)$/i

export interface SafetyContext {
  by: InterpretedBy
  targetWindow: string | null
  /** Program name of that window without the ending, for example "notepad". */
  program?: string | null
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

  if (action.type === 'press_key' && action.key === 'close_tab') warnings.push('Unsaved work in this tab may be lost.')
  if (action.type === 'press_key' && (action.key === 'delete' || action.key === 'backspace')) warnings.push('This may delete what is selected.')
  if (action.type === 'press_key' && action.key === 'print') warnings.push('Some apps print right away.')
  if (action.type === 'press_key' && action.key === 'lock') warnings.push('SignOS stops listening, and Windows asks for your PIN or password.')
  if (action.type === 'click') warnings.push('A button can send, buy or delete something. Check its name.')

  if (action.type === 'type_text' || (action.type === 'press_key' && action.key === 'paste')) {
    const target = ctx.targetWindow?.trim()
    if (!target) warnings.push('SignOS cannot tell which window this will go to.')
    else if (COMMAND_WINDOWS.test(target) || COMMAND_PROGRAMS.test(ctx.program ?? '')) warnings.push('This window runs commands. Check the text first.')
    warnings.push('If text is selected there, this replaces it.')
  }

  if (ctx.by === 'moves') warnings.push('SignOS knew this by how your hands moved. Check that it is what you meant.')
  if (ctx.by === 'claude') warnings.push('This is a best guess from your sentence. Check that it is what you meant.')

  return { needsYes: warnings.length > 0, warnings }
}
