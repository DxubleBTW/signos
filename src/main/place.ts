import type { Rectangle, Size } from 'electron'
import type { Settings } from '@shared/settings'

/**
 * The overlay is one clear window at the bottom of the screen. The page draws its card at the bottom of it,
 * and only the card takes clicks, so the window never has to change size while the card grows.
 */

/** Room for the shadow around the card. Matches --edge in overlay.css. */
const EDGE = 24

/** Inside the screen, so a card that grows is never cut off. */
export function pullBack(b: Rectangle, area: Rectangle): Rectangle {
  return {
    ...b,
    x: Math.max(area.x, Math.min(b.x, area.x + area.width - b.width)),
    y: Math.max(area.y, Math.min(b.y, area.y + area.height - b.height))
  }
}

/** Larger text gets a larger window, as far as the screen allows. `old`: it stays where the user put it. */
export function overlayBounds(textSize: Settings['textSize'], area: Rectangle, old?: Rectangle): Rectangle {
  const k = { normal: 1, large: 1.15, largest: 1.3 }[textSize]
  const width = Math.min(Math.round((620 * k) / 2) * 2, area.width)
  const height = Math.min(Math.round(720 * k), area.height)
  const middle = old ? old.x + old.width / 2 : area.x + area.width / 2
  const bottom = old ? old.y + old.height : area.y + area.height
  return pullBack({ x: Math.round(middle - width / 2), y: bottom - height, width, height }, area)
}

/** The part of the window that is drawn and takes clicks. Clicks anywhere else go to the app behind it. */
export function cardShape(cardHeight: number, { width, height }: Size): Rectangle {
  const h = Math.min(height, Math.ceil(cardHeight) + 2 * EDGE)
  return { x: 0, y: height - h, width, height: h }
}
