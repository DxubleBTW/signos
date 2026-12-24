import { useState } from 'react'

const FLOWS = [
  ['Finding your hands and reading a thumb', 'Stays on your PC', 'While the camera is on', 0],
  ['Settings and shortcuts', 'Stays on your PC', 'Always. The access code is stored encrypted', 0],
  ['How your hands move in a command you taught it', 'Stays on your PC', 'After a Yes, or when you teach it. You can delete them', 0],
  ['The history of your commands', 'Stays on your PC', 'In memory only: the last 100, gone when SignOS closes', 0],
  ['Live camera picture', 'Sign-Speak', 'Only while SignOS listens', 1],
  ['The question the avatar signs', 'Sign-Speak', 'When the avatar is on. It can include a window title', 1],
  ['Your access code', 'The SignOS server', 'When a session starts', 1],
  ['The words of one sentence', 'The SignOS server, then Claude', 'When the built-in rules do not know it and “Ask Claude” is on', 2],
  ['A recording of one sentence', 'The SignOS server, then Sign-Speak', 'Only in the slower mode. SignOS never saves it to your disk', 2]
] as const
const SHOW = [
  ['all', 'Everything'],
  ['stays', 'Stays on your PC'],
  ['leaves', 'Leaves your PC']
] as const

export function Privacy() {
  const [show, setShow] = useState<(typeof SHOW)[number][0]>('all')
  return (
    <section id="privacy" className="part privacy" aria-labelledby="privacy-title">
      <div className="part-head">
        <h2 id="privacy-title" className="part-title">
          Sign-Speak gets your camera picture while SignOS listens
        </h2>
        <p>SignOS sends no screenshots, file lists or window lists. It never records or sends sound.</p>
        <div className="filters" role="group" aria-label="Show">
          {SHOW.map(([id, name]) => (
            <button key={id} type="button" className="filter" aria-pressed={show === id} onClick={() => setShow(id)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            {['What', 'Where it goes', 'When'].map((h) => (
              <th key={h} role="columnheader" scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {FLOWS.map(([what, where, when, hops]) => (
            <tr role="row" key={what} data-hops={hops} data-off={(show === 'stays' && hops > 0) || (show === 'leaves' && hops === 0) || undefined}>
              <th role="rowheader" scope="row">
                {what}
              </th>
              <td role="cell" className="where">
                {where}
              </td>
              <td role="cell">{when}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>The SignOS server never logs your sentences. It logs event names, token counts, costs, status codes, and which access code was used.</p>
    </section>
  )
}
