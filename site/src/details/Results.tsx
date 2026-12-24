import { RESULTS } from '../data/results'
import { More } from '../More'
import { Tries } from './Tries'

const { ways, tries, misread, reading, avatar, claude, hands, live, ordinary } = RESULTS

export function Results() {
  return (
    <section id="results" className="part results" aria-labelledby="results-title">
      <h1 id="results-title" className="huge">
        {ways[1].right} of {tries} commands right.
      </h1>
      <p className="lead">Signed by generated avatars. No Deaf person or signer has tested SignOS yet.</p>
      <Tries />
      <More title="How we tested">
        <ul className="plain">
          <li>
            Two avatars each signed {RESULTS.commands} commands that we had kept out of development. We read this set twice, and changed the limits for a match in between, using other clips. Measured on {RESULTS.date}.
          </li>
          <li>Generated avatars sign more alike than people do. Expect fewer right for you.</li>
          <li>SignOS left all {ordinary.of} ordinary sentences alone.</li>
          <li>
            In the finished app, with the live service, {live.right} of {live.commands} commands came out right. It left {live.alone} of {live.ordinary} ordinary sentences alone.
          </li>
          <li>
            The {live.wrong.length} that went wrong there:
            <ul>
              {live.wrong.map(([signed, did]) => (
                <li key={signed}>
                  “{signed}”: {did.charAt(0).toLowerCase() + did.slice(1)}.
                </li>
              ))}
            </ul>
          </li>
          <li>
            One of them, “{misread.signed}”, was read as “{misread.read}”. A search runs by itself after five seconds, so check it.
          </li>
          <li>
            Your words show about {reading.median.toFixed(0)} seconds after you lower your hands (median of {reading.sentences} sentences, {reading.from} to {reading.to} s). The avatar then takes {avatar.median} s more (median of {avatar.questions} questions).
          </li>
          <li>
            Claude read {claude.right} of {claude.of} typed test sentences right.
          </li>
          <li>
            Hand tracking ran at {hands.from} to {hands.to} frames a second on {hands.clips} clips. None gave a false thumb answer.
          </li>
          <li>One person who does not sign copied the avatar at a real webcam and taught SignOS. “Make it louder” and “Copy this” worked. They found the other commands too hard to copy.</li>
          <li>Not tested: a real screen reader, any Windows except Windows 11, or a screen that Windows scales above 100%. The developer does not know ASL.</li>
        </ul>
      </More>
    </section>
  )
}
