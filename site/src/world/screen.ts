import { color } from '../draw/canvas'
import { SCREEN } from './things'

/** What the 3D computer shows. One short sentence, large enough to read from far away. */
export interface Show {
  kind: 'rest' | 'words' | 'ask' | 'done' | 'no'
  text: string
  /** How much of a sentence has arrived, 0 to 1. */
  part?: number
}

const { w: W, h: H } = SCREEN

function wrap(ctx: CanvasRenderingContext2D, text: string, wide: number): string[] {
  const lines: string[] = ['']
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim()
    if (ctx.measureText(next).width > wide && lines.at(-1)) lines.push(word)
    else lines[lines.length - 1] = next
  }
  return lines
}

export function drawScreen(paper: HTMLCanvasElement, { kind, text, part = 1 }: Show): void {
  const ctx = paper.getContext('2d')!
  ctx.clearRect(0, 0, W, H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, 34)
  ctx.clip()
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, color('wall-1'))
  sky.addColorStop(1, color('wall-2'))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  if (kind === 'rest') {
    ctx.fillStyle = color('toy-white')
    ctx.beginPath()
    ctx.arc(W * 0.68, H * 0.42, 118, 0, 7)
    ctx.fill()
  }
  for (const [name, y, a] of [['wall-3', 0.66, 50], ['wall-4', 0.8, 34]] as const) {
    ctx.fillStyle = color(name)
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * y + Math.sin(x / 210 + y * 9) * a)
    ctx.lineTo(W, H)
    ctx.fill()
  }
  if (kind !== 'rest') {
    ctx.fillStyle = color('toy-white')
    ctx.beginPath()
    ctx.roundRect(90, 150, W - 180, H - 300, 44)
    ctx.fill()
    const mark = kind === 'done' || kind === 'no'
    let size = 132
    const font = () => (ctx.font = `720 ${size}px ${color('font-display')}`)
    font()
    const left = mark ? 370 : 160
    while (wrap(ctx, text, W - left - 150).length > 2 && size > 60) ((size -= 6), font())
    const lines = wrap(ctx, text, W - left - 150)
    ctx.textBaseline = 'middle'
    const all = text.split(' ').length
    let n = 0
    lines.forEach((line, i) => {
      let x = left
      const y = H / 2 + (i - (lines.length - 1) / 2) * size * 1.08
      for (const word of line.split(' ')) {
        const on = Math.min(1, Math.max(0, part * all - n++))
        ctx.globalAlpha = on
        ctx.fillStyle = color('ink')
        ctx.fillText(word, x, y + (1 - on) * 40)
        x += ctx.measureText(`${word} `).width
      }
    })
    ctx.globalAlpha = 1
    if (mark) {
      ctx.fillStyle = color(kind === 'done' ? 'blue' : 'toy-pale')
      ctx.beginPath()
      ctx.arc(240, H / 2, 84, 0, 7)
      ctx.fill()
      ctx.strokeStyle = color('ink')
      ctx.lineWidth = 22
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.beginPath()
      if (kind === 'done') {
        ctx.moveTo(204, H / 2 + 4)
        ctx.lineTo(230, H / 2 + 30)
        ctx.lineTo(278, H / 2 - 28)
      } else {
        ctx.moveTo(208, H / 2)
        ctx.lineTo(272, H / 2)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}
