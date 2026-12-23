# SignOS website

One static page. Needs Node 22 or newer.

```sh
cd site
npm install
npm run media -- "<folder with the test clips>"
npm run dev        # http://localhost:5310
```

The clips are synthetic, are not in the repo, and are copied into the git-ignored `public/media`. Without them the page still builds and shows a hand icon in their place.

| Command | What it does |
|---|---|
| `npm run build` | Checks types and writes the finished page into `dist/` |
| `npm run preview` | Serves `dist/` on http://localhost:5311 with the headers from `public/_headers` |
| `npm test` | Unit tests, then browser tests on `dist/`. Run `npm run build` first. |
| `npm run fake-camera` | Makes the fake webcam picture for the camera test. Needs ffmpeg and the clips. |
| `npm run share` | Takes the share picture from the built first screen. Build before and after. |
| `npm run theme` | Rebuilds the Astryx theme after a change in `src/theme/signosTheme.ts` |
| `npm run track` | Reads the hand path from the clips again. Needs `npm run dev` running. |

The browser tests need Chromium once: `npx playwright install chromium`.

## Where things are

- `src/links.ts`: download link, demo video and the address of the site. Change them here and rebuild.
- `src/styles/tokens.css`: all colors, sizes, corners and shadows.
- `src/desktop/`: the bar and the pretend desktop. `src/sections/`: the page. `src/sim/`: the simulation.
- `src/engine`, `src/shared`, `src/realtime` and `src/renderer/lib` in the folder above are the app's own code. The site reads them and never changes them, so build from the full repo.

## Hosting

`dist/` is plain files for Cloudflare Workers static assets. No file is over 25 MiB. `_headers` holds the content policy. There is no server code and there are no keys.

See `TODO.md` for facts that are still missing.
