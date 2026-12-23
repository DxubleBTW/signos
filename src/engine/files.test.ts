import { expect, it } from 'vitest'
import { isSafeToOpen } from './files'

it.each(['cv.pdf', 'Budget 2026.xlsx', 'photo.JPG', 'notes.txt', 'talk.pptx', 'clip.mp4', 'page.csv'])('opens %s', (f) =>
  expect(isSafeToOpen(f)).toBe(true)
)
it.each([
  'setup.exe', 'a.BAT', 'a.cmd', 'a.ps1', 'a.vbs', 'a.js', 'a.msi', 'a.lnk', 'a.url', 'a.reg', 'a.hta', 'a.scr', 'a.docm', 'a.xlsm',
  'cv.pdf.exe', 'cv.pdf.exe ', 'cv.exe.', 'noextension', 'a.html', 'a.iso', 'a.zip', 'x.txt:evil.exe'
])('refuses %s', (f) => expect(isSafeToOpen(f)).toBe(false))
