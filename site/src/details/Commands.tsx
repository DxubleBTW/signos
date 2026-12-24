import { Topic } from '../More'
import { TOPICS } from '../data/sentences'

/** What it can do, sorted by what people want to do. */
export function Commands() {
  return (
    <section id="commands" className="part commands" aria-labelledby="commands-title">
      <h2 id="commands-title" className="huge">
        Ask in your own words.
      </h2>
      <p className="lead">Name any app, site, file, search or button. These are only examples.</p>
      <div className="topics">
        {TOPICS.map((t) => (
          <Topic key={t.title} title={t.title}>
            {t.lines.map((l) => (
              <li key={l.sentence}>
                {l.sentence} {l.asks && <span className="asks">asks first</span>}
              </li>
            ))}
          </Topic>
        ))}
      </div>
      <p>“Asks first” means nothing happens until your Yes. Shortcuts let you pick your own sentence for any of these.</p>
    </section>
  )
}
