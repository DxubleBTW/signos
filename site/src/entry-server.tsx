import { StrictMode, type ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { SITE_URL } from './links'
import { LivePage } from './live/LivePage'
import { Details } from './pages/Details'
import { Home } from './pages/Home'

/** The pages, by file name. */
const PAGES: Record<string, ReactNode> = { index: <Home />, details: <Details />, live: <LivePage /> }
export const pages = Object.keys(PAGES)

/** For links in chats and posts. */
export const shareTags = (title: string, description: string, path = '/'): string =>
  [
    ['property', 'og:type', 'website'],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:image', `${SITE_URL}/share.png`],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', 'The first screen of the SignOS website: large words beside a sky-blue 3D laptop, with apps floating around it'],
    ['name', 'twitter:card', 'summary_large_image'],
    ...(SITE_URL ? [['property', 'og:url', SITE_URL + path]] : [])
  ]
    .map(([kind, key, value]) => `    <meta ${kind}="${key}" content="${value}" />\n`)
    .join('') + (SITE_URL ? `    <link rel="canonical" href="${SITE_URL}${path}" />\n` : '')

export const render = (page: string): string => renderToString(<StrictMode>{PAGES[page]}</StrictMode>)
