import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { App } from './App'
import { SITE_URL } from './links'

/** For links in chats and posts. */
export const shareTags = (title: string, description: string): string =>
  [
    ['property', 'og:type', 'website'],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:image', `${SITE_URL}/share.png`],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', 'The SignOS website: “Use your computer in your own language” beside a pretend Windows desktop, where a slim bar asks “Close Notepad?”'],
    ['name', 'twitter:card', 'summary_large_image'],
    ...(SITE_URL ? [['property', 'og:url', `${SITE_URL}/`]] : [])
  ]
    .map(([kind, key, value]) => `    <meta ${kind}="${key}" content="${value}" />\n`)
    .join('') + (SITE_URL ? `    <link rel="canonical" href="${SITE_URL}/" />\n` : '')

export const render = (): string =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>
  )
