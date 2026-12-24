import { More } from '../More'

const FLOWS = [
  ['Finding your hands and reading a thumb', 'Stays on your PC', 'While the camera is on'],
  ['Settings and shortcuts', 'Stays on your PC', 'Always. The access code is stored encrypted'],
  ['How your hands move in a command you taught it', 'Stays on your PC', 'After a Yes, or when you teach it. You can delete them'],
  ['The history of your commands', 'Stays on your PC', 'In memory only: the last 100, gone when SignOS closes'],
  ['Live camera picture', 'Sign-Speak', 'Only while SignOS listens'],
  ['The question the avatar signs', 'Sign-Speak', 'When the avatar is on. It can include a window title'],
  ['Your access code', 'The SignOS server', 'When a session starts'],
  ['The words of one sentence', 'The SignOS server, then Claude', 'When the built-in rules do not know it and “Ask Claude” is on'],
  ['A recording of one sentence', 'The SignOS server, then Sign-Speak', 'Only in the slower mode. SignOS never saves it to your disk']
] as const

export function Privacy() {
  return (
    <section id="privacy" className="part privacy" aria-labelledby="privacy-title">
      <h2 id="privacy-title" className="huge">
        Your camera is only live while SignOS listens
      </h2>
      <div className="flows">
        <div>
          <h3>Stays on your PC</h3>
          <p>Hand tracking, taught movements, history, settings.</p>
        </div>
        <div>
          <h3>Goes to Sign-Speak</h3>
          <p>Your camera picture and the avatar’s question.</p>
        </div>
        <div>
          <h3>Goes to Claude</h3>
          <p>The words of a sentence that the built-in rules do not know.</p>
        </div>
      </div>
      <More title="Everything that is stored or sent">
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
            {FLOWS.map(([what, where, when]) => (
              <tr role="row" key={what}>
                <th role="rowheader" scope="row">
                  {what}
                </th>
                <td role="cell">{where}</td>
                <td role="cell">{when}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>SignOS sends no screenshots, file lists or window lists. It never records or sends sound.</p>
        <p>The SignOS server never logs your sentences. It logs event names, token counts, costs, status codes, and which access code was used.</p>
      </More>
    </section>
  )
}
