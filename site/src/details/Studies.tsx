/** What others found. Only the words in quotes are the study's own. */
const STUDIES = [
  {
    says: '“Results indicate a slight usability preference for ASL.”',
    what: 'Deaf people signed to a personal assistant, next to Tap to Alexa and smart home apps. The differences in the scores were not statistically significant.',
    who: 'Tran and others, CHI 2024',
    link: 'https://arxiv.org/abs/2404.14605'
  },
  {
    says: 'With dirty hands, people clearly preferred ASL to touch apps.',
    what: 'The same idea in a simulated kitchen. The preference was not larger than in earlier work with clean hands.',
    who: 'DeVries and others, CHI 2024 extended abstracts',
    link: 'https://arxiv.org/abs/2404.14610'
  }
]

export function Studies() {
  return (
    <section id="studies" className="part studies" aria-labelledby="studies-title">
      <div className="part-head">
        <h2 id="studies-title" className="part-title">
          Voice control needs speech. ASL users have their own language.
        </h2>
        <p>
          A 2021 paper puts the number of Deaf ASL users in the United States at about 250,000 to more than 500,000. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9257506/">James and others, Public Health Reports</a>
        </p>
      </div>
      {STUDIES.map((s) => (
        <figure key={s.link}>
          <blockquote>{s.says}</blockquote>
          <figcaption>
            {s.what} <a href={s.link}>{s.who}</a>
          </figcaption>
        </figure>
      ))}
      <p>In both studies a person behind the scenes did the reading, not software. Neither one tested SignOS.</p>
    </section>
  )
}
