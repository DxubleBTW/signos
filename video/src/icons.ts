/** Small app icons for the taskbar, drawn for the film. None of them is a real product's icon. */
const svg = (inside: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inside}</svg>`)}`
export const ICONS = {
  start: svg('<g fill="#0b83c4"><rect x="4" y="4" width="11" height="11" rx="2"/><rect x="17" y="4" width="11" height="11" rx="2"/><rect x="4" y="17" width="11" height="11" rx="2"/><rect x="17" y="17" width="11" height="11" rx="2"/></g>'),
  files: svg('<path d="M3 9a3 3 0 0 1 3-3h6l3 3h11a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#f2b632"/><path d="M3 14h26v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="#ffd873"/>'),
  web: svg('<circle cx="16" cy="16" r="13" fill="#4cc3fa"/><g fill="none" stroke="#fff" stroke-width="2"><ellipse cx="16" cy="16" rx="5.5" ry="13"/><path d="M4 12h24M4 20h24"/></g>'),
  note: svg('<rect x="5" y="4" width="22" height="25" rx="3" fill="#fff" stroke="#8ed8fc"/><path d="M5 7a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v4H5z" fill="#0b83c4"/><path d="M9 16h14M9 20h14M9 24h8" stroke="#8ab4cc" stroke-width="2"/>'),
  mail: svg('<rect x="3" y="6" width="26" height="20" rx="3" fill="#d3ecfb" stroke="#8ed8fc"/><path d="M4 8l12 9 12-9" fill="none" stroke="#0b83c4" stroke-width="2.4"/>')
}
export type AppIcon = keyof typeof ICONS
