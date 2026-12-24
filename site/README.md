# SignOS website

Three static pages: the first page, `/details` and `/live`. Needs Node 22 or newer.

```sh
cd site
npm install
npm run media -- "<folder with the test clips>" "<folder with desktop-v2-subject-3.mp4>"
npm run dev -- --port 5312
```

The clips are synthetic, are not in the repo, and are copied into the git-ignored `public/media`. Without them the page still builds and shows a hand icon in their place.

| Command | What it does |
|---|---|
| `npm run build` | Checks types and writes the finished page into `dist/` |
| `npm run preview` | Serves `dist/` on http://localhost:5312 with the headers from `public/_headers` |
| `npm test` | Unit tests, then browser tests on `dist/`. Run `npm run build` first. |
| `npm run fake-camera` | Makes the fake webcam picture for the camera test. Needs ffmpeg and the clips. |
| `npm run share` | Takes the share picture from the built first screen. Build before and after. |
| `npm run theme` | Rebuilds the Astryx theme after a change in `src/theme/signosTheme.ts` |
| `npm run track -- [clip]` | Reads the hand path from the clips again. Needs the dev server on port 5312. |
| `node scripts/smooth.mjs` | Scrolls the first page on a CPU slowed down four times and prints the frame times |

The browser tests need Chromium once: `npx playwright install chromium`.

## Where things are

- `src/links.ts`: download link, demo video and the address of the site. Change them here and rebuild.
- `src/styles/tokens.css`: all colors, sizes, corners and shadows.
- `src/data/results.ts`: every measured number. A test compares them with the README in the folder above.
- `src/thread/`: the ribbon, the hand line and the camera. `src/scenes/`: the seven scenes. `src/details/` and `src/live/`: the other pages.
- `src/desktop/`: the bar and the pretend desktop. `src/sim/`: the simulation.
- `src/engine`, `src/shared`, `src/realtime`, `src/renderer/lib`, `src/main/controller.ts` and `src/main/serverClient.ts` in the folder above are the app's own code. The site reads them and never changes them, so build from the full repo.

## Hosting

`dist/` is plain files for Cloudflare Workers static assets. No file is over 25 MiB. `_headers` holds the content policy. There is no server code and there are no keys.

`/live` calls the SignOS server in `../server`. That server only answers sites in its `SITE_ORIGINS` list, so add the public address there first.

See `TODO.md` for facts that are still missing.
