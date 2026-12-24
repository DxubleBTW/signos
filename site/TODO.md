# Missing facts and open work

The pages are clean without these. Fill them in when they are known.

## Facts

- [DATA NEEDED: address of the demo video] `DEMO_VIDEO_URL` in `src/links.ts`. A link in the footer shows up by itself.
- [DATA NEEDED: the first public GitHub release, with the file name `SignOS-Setup-1.0.0.exe`] Then set `RELEASED` in `src/links.ts` to true, build and deploy.
- [DATA NEEDED: who to name as the maker] The footer names no person.
- Unknown, and left out of the page: how long Sign-Speak keeps recordings from the slower mode.

## Work

- `public/media` is not in the repo. The PC that builds the site needs the clips, `show-desktop.mp4` among them. See `scripts/media.mjs`.
- When the test numbers change, change `src/data/results.ts` only.
- After a change to the first screen: `npm run build`, `npm run share`, `npm run build`.
- Check the practice Windows warning on `/details` against the real one once the installer exists.
- Not done: a real call to Sign-Speak from `/live` (the tests use a copy of the service), a real screen reader, a real phone, Safari and Firefox, a real webcam.
- The site is online at https://signos.signos-app.workers.dev, on the same address as the server. To update it: `npm run build` here, then `npx wrangler deploy` in `../server`.
