# SignOS screen gallery (dev only)

Shows every overlay phase and panel page with a fake `window.signos`, so the UI can be reviewed without the main process.
None of this is in the production build. `electron.vite.config.ts` only builds `overlay.html` and `panel.html`.

Run from the repo root:

```
npx vite --config src/renderer/dev/vite.config.ts
```

Then open http://localhost:5199/dev/gallery.html in a browser.
One screen on its own: http://localhost:5199/dev/frame.html?view=overlay&fixture=confirm&theme=dark&size=large

- `view`: `overlay` or `panel`
- `fixture`: an id from `fixtures.ts`
- `theme`: `light`, `dark` or `system`. `size`: `normal`, `large` or `largest`
- `live=1`: lets the mock run actions and timers. Without it, the countdown restarts so the screen stays put.

Screenshots, with the dev server running (unset `ELECTRON_RUN_AS_NODE` first if your shell sets it):

```
npx electron src/renderer/dev/shoot.mjs out/screens
npx electron src/renderer/dev/shoot.mjs out/screens confirm   # only names that contain "confirm"
```

This writes PNGs for every fixture, plus dark, large picture, largest text, 200% zoom and forced colors versions of a few.

Three more scripts use the same server:

- `npx electron src/renderer/dev/act.mjs` moves the mouse, holds up a thumb and records keys, with a picture after each step.
- `npx electron src/renderer/dev/film.mjs` takes a row of pictures during each animation.
- `npx electron src/renderer/dev/axe.mjs light` checks every screen with axe-core, in the themes you name.
