import { useState } from 'react'
import { percent, RESULTS } from '../data/results'

/** One line made of every try. It has a gap where nothing was offered, and a dark piece where the offer was wrong. */

const { tries, ways } = RESULTS
const SNAKE = 'M30 40H890C1010 40 1010 150 890 150H110C-10 150 -10 260 110 260H970'
/** The pieces that go wrong are spread out. Which ones they are says nothing. */
const RANK = Array.from({ length: tries }, (_, i) => (i * 23 + 11) % tries)

export function Tries() {
  const [now, setNow] = useState(0)
  const way = ways[now]!
  const nothing = tries - way.right - way.wrong
  return (
    <div className="tries">
      <div className="filters" role="group" aria-label="What SignOS had to go on">
        {ways.map((w, i) => (
          <button key={w.id} type="button" className="filter" aria-pressed={i === now} onClick={() => setNow(i)}>
            {w.name}
          </button>
        ))}
      </div>
      <div role="status">
        <p className="tries-sum">
          <strong>
            {way.right} of {tries} right ({percent(way.right)}%).
          </strong>{' '}
          <span className="tries-wrong">{way.wrong} offered a wrong action.</span> <span className="tries-none">{nothing} offered nothing.</span>
        </p>
        <p>{way.says}</p>
      </div>
      <svg viewBox="0 0 1000 300" aria-hidden="true">
        {RANK.map((rank, i) => (
          <path
            key={i}
            d={SNAKE}
            pathLength={tries}
            data-was={rank < way.right ? 'right' : rank < way.right + way.wrong ? 'wrong' : 'nothing'}
            strokeDasharray={`0.95 ${tries}`}
            strokeDashoffset={-i - 0.025}
            style={{ transitionDelay: `${i * 9}ms` }}
          />
        ))}
      </svg>
      <table className="sr-only">
        <caption>Tries that ended in the right action, out of {tries}</caption>
        <thead>
          <tr>
            <th scope="col">What SignOS had</th>
            <th scope="col">Right</th>
            <th scope="col">Wrong action offered</th>
          </tr>
        </thead>
        <tbody>
          {ways.map((w) => (
            <tr key={w.id}>
              <th scope="row">{w.name}</th>
              <td>{w.right}</td>
              <td>{w.wrong}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
