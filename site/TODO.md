# Missing facts and open work

The page is clean without these. Fill them in when they are known.

## Facts

- [DATA NEEDED: address of the demo video, and an English caption file if we host it here] Goes in `src/links.ts`. The section shows up by itself.
- [DATA NEEDED: the first GitHub release, with the file name `SignOS-Setup-1.0.0.exe`] It does not exist yet. All three download buttons lead there.
- [DATA NEEDED: who to name as the maker] The footer names no person.
- [DATA NEEDED: public address of the site] `SITE_URL` in `src/links.ts`. Until then the share picture has no full address, and most apps will not show it.
- Unknown, and left out of the page: how long Sign-Speak keeps recordings from the slower mode.

## Work

- The share picture is `public/share.png`. After a change to the first screen: `npm run build`, `npm run share`, `npm run build`.
- Someone should open the James article once and compare the quote. The site blocked our automatic check. The two CHI quotes were compared with the abstracts.
- `docs/SUBMISSION-NOTES.md` still says 82 screens in the accessibility scan. The page says 47.
- Check the Windows warning in section "Install it" against the real one once the installer exists.
- The numbers come from `docs/SUBMISSION-NOTES.md` on December 23, 2026. If a newer test run replaces them, change `src/sections/Story.tsx` and `src/sections/Rest.tsx`.
- Not done: a real screen reader, a real phone, Safari and Firefox, a real webcam (tests use a fake one).
