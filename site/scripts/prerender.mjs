import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Writes each page's words into its HTML file, so they are there before any script runs. */
const site = resolve(import.meta.dirname, '..')
const { pages, render, shareTags } = await import(pathToFileURL(resolve(site, 'dist-server/entry-server.js')))
const font = readdirSync(resolve(site, 'dist/assets')).find((f) => /hanken-grotesk-latin-wght-normal.*\.woff2$/.test(f))
if (!font) throw new Error('the font is missing from the build')

for (const name of pages) {
  const file = resolve(site, `dist/${name}.html`)
  const page = readFileSync(file, 'utf8')
  if (!page.includes('<!--page-->')) throw new Error(`dist/${name}.html has no place for the page`)
  const [, title] = /<title>(.*?)<\/title>/.exec(page)
  const [, description] = /name="description" content="(.*?)"/.exec(page)
  const tags = shareTags(title, description, name === 'index' ? '/' : `/${name}`)
  writeFileSync(
    file,
    page
      .replace('<!--page-->', () => render(name))
      .replace('</head>', () => `  <link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin />\n${tags}  </head>`)
  )
}
console.log(`pages written: ${pages.join(', ')}`)
