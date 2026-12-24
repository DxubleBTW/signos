import { TextInput } from '@astryxdesign/core/TextInput'
import { useState } from 'react'
import { GROUPS, type Group } from '../data/sentences'
import { PcStage, usePc } from '../desktop/Pc'
import { Icon } from '../Icon'

/** Find a sentence, press it, and it runs on the desktop beside the list. The groups come from the app's own rules. */

const KINDS: [Group, string, string][] = [
  ['runs', 'Runs after five seconds', 'You see it first. A “no” stops it.'],
  ['asks', 'Always waits for Yes', 'These can lose or send something.'],
  ['never', 'Never runs', 'A sentence with “don’t” is not a command.']
]
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '')

export function Commands() {
  const pc = usePc()
  const [find, setFind] = useState('')
  const [kind, setKind] = useState<Group | 'all'>('all')
  const [now, setNow] = useState('')
  const shown = KINDS.filter(([id]) => kind === 'all' || kind === id)
    .map(([id, title, note]) => ({ id, title, note, lines: GROUPS[id].filter((l) => plain(`${l.sentence} ${l.does}`).includes(plain(find).trim())) }))
    .filter((g) => g.lines.length)
  const count = shown.reduce((n, g) => n + g.lines.length, 0)
  const sign = (sentence: string) => {
    setNow(sentence)
    pc.sign(sentence)
    pc.box.current?.scrollIntoView({ block: 'nearest', behavior: document.documentElement.dataset.motion === 'on' ? 'smooth' : 'auto' })
  }
  return (
    <section id="commands" className="part commands" aria-labelledby="commands-title">
      <div className="commands-pc">
        <PcStage pc={pc} label="Pretend desktop" onType={undefined} />
      </div>
      <div className="commands-list">
        <h2 id="commands-title" className="part-title">
          It can only do what is on its list
        </h2>
        <p>Press a sentence. It runs on the pretend desktop, with the app’s own rules.</p>
        <div className="finder">
          <TextInput label="Find a command" value={find} onChange={setFind} placeholder="volume" autoComplete="off" />
          <div className="filters" role="group" aria-label="Show">
            {[['all', 'All'] as const, ...KINDS].map(([id, name]) => (
              <button key={id} type="button" className="filter" aria-pressed={kind === id} onClick={() => setKind(id)}>
                {name}
              </button>
            ))}
          </div>
        </div>
        <p role="status" className="sr-only">
          {find || kind !== 'all' ? `${count} ${count === 1 ? 'command' : 'commands'}` : ''}
        </p>
        {shown.map((g) => (
          <div key={g.id} className="group">
            <h3>{g.title}</h3>
            <p className="soft">{g.note}</p>
            <ul>
              {g.lines.map(({ sentence, does }) => (
                <li key={sentence}>
                  <button type="button" className="line" data-now={now === sentence || undefined} onClick={() => sign(sentence)}>
                    <span>{sentence}</span>
                    {does && plain(does) !== plain(sentence) && <span className="line-does">{does}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!count && (
          <p className="nothing">
            No sample matches “{find}”. <button type="button" className="text-button" onClick={() => (setFind(''), setKind('all'))}>Show all</button>
          </p>
        )}
        <p className="soft with-icon">
          <Icon name="hand-waving" size={20} /> You can say these in other ways too. Your own shortcuts work as well.
        </p>
      </div>
    </section>
  )
}
