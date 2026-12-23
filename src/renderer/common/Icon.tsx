import undo from '@phosphor-icons/core/bold/arrow-counter-clockwise-bold.svg?raw'
import smaller from '@phosphor-icons/core/bold/arrows-in-simple-bold.svg?raw'
import larger from '@phosphor-icons/core/bold/arrows-out-simple-bold.svg?raw'
import check from '@phosphor-icons/core/bold/check-bold.svg?raw'
import history from '@phosphor-icons/core/bold/clock-counter-clockwise-bold.svg?raw'
import shortcut from '@phosphor-icons/core/bold/lightning-bold.svg?raw'
import more from '@phosphor-icons/core/bold/dots-three-bold.svg?raw'
import settings from '@phosphor-icons/core/bold/gear-six-bold.svg?raw'
import hand from '@phosphor-icons/core/bold/hand-waving-bold.svg?raw'
import key from '@phosphor-icons/core/bold/key-bold.svg?raw'
import keyboard from '@phosphor-icons/core/bold/keyboard-bold.svg?raw'
import hide from '@phosphor-icons/core/bold/minus-bold.svg?raw'
import pencil from '@phosphor-icons/core/bold/pencil-simple-bold.svg?raw'
import start from '@phosphor-icons/core/bold/student-bold.svg?raw'
import down from '@phosphor-icons/core/bold/thumbs-down-bold.svg?raw'
import up from '@phosphor-icons/core/bold/thumbs-up-bold.svg?raw'
import warning from '@phosphor-icons/core/bold/warning-bold.svg?raw'
import close from '@phosphor-icons/core/bold/x-bold.svg?raw'
import play from '@phosphor-icons/core/fill/play-fill.svg?raw'
import stop from '@phosphor-icons/core/fill/stop-fill.svg?raw'

/** Phosphor icons, MIT licence. Only decoration: the control around an icon says what it does. */
const ICONS = { undo, smaller, larger, check, history, shortcut, more, settings, hand, key, keyboard, hide, pencil, start, down, up, warning, close, play, stop }
export type IconName = keyof typeof ICONS

export function Icon({ name }: { name: IconName }) {
  return <span className="icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}
