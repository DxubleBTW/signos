# Notes for the submission

Facts to use in the form. Every number here came from a run we can repeat.

## Product feedback for Sign-Speak
- The call setup refuses more than 64 ICE candidates in one PATCH (`invalid_sdpfrag`). The guide does not mention it, and its sample code sends all candidates at once. A PC with five network adapters found about 70, so every call failed until we sent them in batches.
- Sign Activity Detection reported the start of signing up to 1.8 s late, so the first sign was lost ("Open Notepad" became "Notepad"). `preroll_frames` fixed it once we worked out the number of frames from our own hand tracking. A longer preroll by default would help people who do not track hands.
- It did not always report `idle` after signing stopped. In one run on a still picture with a raised hand it stayed on `signing` for over 45 seconds, and the interim model kept writing new sentences. Part of this was our test clip, which froze with the hand up.
- Billing keeps running while a sentence is stuck open. A maximum sentence length on the server would protect small apps.
- Good: the event contract matched the docs, `item_id` made partial and final text easy to join, and one call carried recognition and the avatar.

## Measured so far (synthetic clips, Dec 23, 2026, home connection)
- Signing stopped to final words: median 1.5 s over 6 sentences.
- Final words to action shown: 6 ms when the rules know the sentence.
- Action shown to avatar signing: median 0.6 s.
- Claude fallback: 10 of 10 test sentences right, $0.0008 for all ten.

## Hand tracking on the PC (MediaPipe Hand Landmarker, runs locally, no video leaves for it)
- 18.4 to 19.6 frames a second on 19 test clips, in a worker, so the window never freezes.
- It ends sentences when the hands go down, finds where a sentence began, draws the hands on the picture, warns when a hand leaves the picture, and reads a held thumb as Yes or No.
- Thumbs up and down is a plain gesture. We do not call it ASL.
- No false thumb answer in any of the 19 clips. The longest accidental thumb was 0.2 s of the 1 s needed.

## Live checks (synthetic clips, they test the plumbing only)
- Dec 23, last run: 10 clips. All 10 sentences ended by themselves. 5 were read right: open Notepad, turn the volume up, close Notepad, don't close Notepad, write thank you. "Open the calculator" was read as "Open the notepad", and SignOS asked "Open Notepad?" first. The other 4 misreadings ran nothing.
- This is why the words and the action always show before anything runs.
- Avatar clips are not real signers. We do not know how well this works for a real person signing.

## Accessibility checks
- axe-core on 82 screens (every state, light and dark): 0 problems, WCAG 2.2 AA rules.
- Looked at by hand: Windows high contrast colors, 200% zoom, three text sizes, reduced motion.
- Not done: a real screen reader, and any test with a Deaf person.
