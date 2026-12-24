import { Commands } from '../details/Commands'
import { Install } from '../details/Install'
import { Privacy } from '../details/Privacy'
import { Results } from '../details/Results'
import { Ringed } from '../details/Ringed'
import { Studies } from '../details/Studies'
import { Shell } from '../Shell'

const PARTS = [
  ['commands', 'Commands'],
  ['results', 'Test results'],
  ['privacy', 'Privacy'],
  ['studies', 'Studies'],
  ['install', 'Install']
]

export function Details() {
  return (
    <Shell page="details">
      <div className="details">
        <div className="details-top">
          <h1 className="huge">
            What it does, and what it gets <Ringed>wrong.</Ringed>
          </h1>
          <nav aria-label="On this page">
            {PARTS.map(([id, name]) => (
              <a key={id} href={`#${id}`}>
                {name}
              </a>
            ))}
          </nav>
        </div>
        <svg className="details-pour" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0H1000C560 8 326 26 326 100H254C254 26 160 8 0 6Z" />
        </svg>
        <Commands />
        <Results />
        <Privacy />
        <Studies />
        <Install />
      </div>
    </Shell>
  )
}
