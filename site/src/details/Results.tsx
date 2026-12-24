import { RESULTS } from '../data/results'
import { More, Topic } from '../More'
import { Tries } from './Tries'

const { ways, tries, reading, avatar, claude, hands, live, ordinary } = RESULTS

export function Results() {
  return (
    <section id="results" className="part results" aria-labelledby="results-title">
      <h1 id="results-title" className="huge">
        {ways[1].right} of {tries} commands right.
      </h1>
      <p className="lead">Test clips, signed by computer-made avatars.</p>
      <Tries />
      <More title="How we tested">
        <div className="topics">
          <Topic level="h2" title="The test">
            <li>
              {RESULTS.commands} commands, two avatars each: {tries} tries
            </li>
            <li>All kept out of development</li>
            <li>Run twice, with limits tuned on other clips in between</li>
            <li>
              All {ordinary.of} ordinary sentences left alone
            </li>
          </Topic>
          <Topic level="h2" title="In the finished app">
            <li>
              {live.right} of {live.commands} commands right, with the live service
            </li>
            <li>
              {live.alone} of {live.ordinary} ordinary sentences left alone
            </li>
            <li>
              {claude.right} of {claude.of} typed sentences read right by Claude
            </li>
          </Topic>
          <Topic level="h2" title="What went wrong there">
            {live.wrong.map(([signed, did]) => (
              <li key={signed}>
                “{signed}”: {did.charAt(0).toLowerCase() + did.slice(1)}
              </li>
            ))}
          </Topic>
          <Topic level="h2" title="Speed">
            <li>
              Your words: about {reading.median.toFixed(0)} seconds after you lower your hands
            </li>
            <li>The avatar’s answer: {avatar.median} seconds later</li>
            <li>
              Hand tracking: {hands.from} to {hands.to} pictures a second
            </li>
          </Topic>
          <Topic level="h2" title="At a real webcam">
            <li>One person copied the avatar’s signs, without knowing ASL</li>
            <li>“Make it louder” and “Copy this” worked</li>
            <li>The other signs were too hard to copy</li>
          </Topic>
          <Topic level="h2" title="Keep in mind">
            <li>Avatars sign more alike than people do, so expect fewer right for you</li>
            <li>Not tried: a screen reader, older Windows, or a screen scaled above 100%</li>
          </Topic>
        </div>
        <p>Measured on {RESULTS.date}.</p>
      </More>
    </section>
  )
}
