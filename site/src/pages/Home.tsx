import { Ask } from '../scenes/Ask'
import { Dont } from '../scenes/Dont'
import { Drive } from '../scenes/Drive'
import { End } from '../scenes/End'
import { Hand } from '../scenes/Hand'
import { Sign } from '../scenes/Sign'
import { Top } from '../scenes/Top'
import { Shell } from '../Shell'
import { World } from '../thread/World'

export function Home() {
  return (
    <Shell page="home">
      <World>
        <Top />
        <Sign />
        <Ask />
        <Drive />
        <Dont />
        <Hand />
        <End />
      </World>
    </Shell>
  )
}
