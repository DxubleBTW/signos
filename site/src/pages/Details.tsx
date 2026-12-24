import { Commands } from '../details/Commands'
import { Install } from '../details/Install'
import { Privacy } from '../details/Privacy'
import { Results } from '../details/Results'
import { Teach } from '../details/Teach'
import { Shell } from '../Shell'

export function Details() {
  return (
    <Shell page="details">
      <div className="details">
        <Results />
        <Commands />
        <Teach />
        <Privacy />
        <Install />
      </div>
    </Shell>
  )
}
