import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { readApps } from './apps'
import { findUserFiles } from './files'

let dir = ''
afterEach(() => rm(dir, { recursive: true, force: true }))

it('finds documents and skips programs, hidden folders and node_modules', async () => {
  dir = await mkdtemp(join(tmpdir(), 'signos-'))
  for (const d of ['work', '.git', 'node_modules']) await mkdir(join(dir, d))
  for (const f of ['a.pdf', 'work/b.docx', 'work/run.exe', '.git/c.txt', 'node_modules/d.md']) await writeFile(join(dir, f), '')
  expect((await findUserFiles([dir, dir, join(dir, 'missing')])).map((f) => f.name)).toEqual(['a.pdf', 'b.docx'])
})

it('keeps apps and drops uninstallers, links and scripts', () => {
  const json = JSON.stringify([
    { Name: 'Notepad', AppID: 'Microsoft.WindowsNotepad_8wekyb3d8bbwe!App' },
    { Name: 'notepad', AppID: 'other' },
    { Name: 'Uninstall Foo', AppID: '{x}\\foo\\unins000.exe' },
    { Name: 'Foo on the web', AppID: 'https://foo.example' },
    { Name: 'Setup script', AppID: '{x}\\foo\\setup.bat' },
    { Name: 5, AppID: 'x' }
  ])
  expect(readApps(json)).toEqual([{ name: 'Notepad', id: 'Microsoft.WindowsNotepad_8wekyb3d8bbwe!App' }])
  expect(readApps('{"Name":"Only","AppID":"One"}')).toHaveLength(1)
  expect(readApps('')).toEqual([])
})
