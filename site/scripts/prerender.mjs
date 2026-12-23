import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Writes the page's words into dist/index.html, so they are there before any script runs. */
const site = resolve(import.meta.dirname, '..')
const { render, shareTags } = await import(pathToFileURL(resolve(site, 'dist-server/entry-server.js')))
const file = resolve(site, 'dist/index.html')
const page = readFileSync(file, 'utf8')
if (!page.includes('<!--page-->')) throw new Error('dist/index.html has no place for the page')
const font = readdirSync(resolve(site, 'dist/assets')).find((f) => /hanken-grotesk-latin-wght-normal.*\.woff2$/.test(f))
if (!font) throw new Error('the font is missing from the build')
const [, title] = /<title>(.*?)<\/title>/.exec(page)
const [, description] = /name="description" content="(.*?)"/.exec(page)
writeFileSync(
  file,
  page
    .replace('<!--page-->', () => render())
    .replace('</head>', `  <link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin />\n${shareTags(title, description)}  </head>`)
)
console.log('page written into dist/index.html')
