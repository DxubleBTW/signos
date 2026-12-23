import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Writes the page's words into dist/index.html, so they are there before any script runs. */
const site = resolve(import.meta.dirname, '..')
const { render } = await import(pathToFileURL(resolve(site, 'dist-server/entry-server.js')))
const file = resolve(site, 'dist/index.html')
const page = readFileSync(file, 'utf8')
if (!page.includes('<!--page-->')) throw new Error('dist/index.html has no place for the page')
const font = readdirSync(resolve(site, 'dist/assets')).find((f) => /hanken-grotesk-latin-wght-normal.*\.woff2$/.test(f))
if (!font) throw new Error('the font is missing from the build')
writeFileSync(
  file,
  page
    .replace('<!--page-->', () => render())
    .replace('</head>', `  <link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin />\n  </head>`)
)
console.log('page written into dist/index.html')
