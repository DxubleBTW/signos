# Notes for the submission

Facts to use in the form. Every number here came from a run we can repeat.

## Product feedback for Sign-Speak
- The call setup refuses more than 64 ICE candidates in one PATCH (`invalid_sdpfrag`). The guide does not mention it, and its sample code sends all candidates at once. A PC with five network adapters found about 70, so every call failed until we sent them in batches.
- Sign Activity Detection reported the start of signing up to 1.8 s late, so the first sign was lost ("Open Notepad" became "Notepad"). `preroll_frames` fixed it once we worked out the number of frames from our own hand tracking. A longer preroll by default would help people who do not track hands.
- It did not always report `idle` after signing stopped. In one run on a still picture with a raised hand it stayed on `signing` for over 45 seconds, and the interim model kept writing new sentences. Part of this was our test clip, which froze with the hand up.
- The video pipeline sometimes ran far behind the camera on Dec 23: `signing` events came 5 to 29 seconds late, while the data channel answered in 0.1 to 0.4 s and no packets were lost. Nothing in the events says so. A timestamp or a frame number on each event would let an app notice it. SignOS now works it out from its own hand tracking and waits that much longer before it ends a sentence.
- After a still picture, Chromium's bandwidth estimate fell from 1,600 to 130 kbps in the first second of signing, so the first signs were sent blurred. A minimum bitrate in the remote description (`x-google-min-bitrate`) fixed it. That line would help in the WebRTC guide.
- `slr.fps: 30` against the default 15, one run of 10 clips each after those fixes: 5 right against 6, and answers took about twice as long. We stayed at 15.
- The `hint` on `POST /sign/translations` changed nothing on 10 clips.
- Billing keeps running while a sentence is stuck open. A maximum sentence length on the server would protect small apps.
- Good: the event contract matched the docs, `item_id` made partial and final text easy to join, and one call carried recognition and the avatar.

## Measured so far (synthetic clips, Dec 23, 2026, home connection)
- Signing stopped to final words: median 2.0 s over 15 sentences (1.4 to 5.1 s). An earlier run gave 1.5 s over 6.
- Final words to action shown: 6 ms when the rules know the sentence.
- Action shown to avatar signing: median 2.5 s over 6 questions. An earlier run gave 0.6 s.
- Claude fallback: 10 of 10 test sentences right, $0.0008 for all ten.

## Hand tracking on the PC (MediaPipe Hand Landmarker, runs locally, no video leaves for it)
- 18.4 to 19.6 frames a second on 19 test clips, in a worker, so the window never freezes.
- It ends sentences when the hands go down, finds where a sentence began, draws the hands on the picture, warns when a hand leaves the picture, and reads a held thumb as Yes or No.
- Thumbs up and down is a plain gesture. We do not call it ASL.
- No false thumb answer in any of the 19 clips. The longest accidental thumb was 0.2 s of the 1 s needed.

## Live checks (synthetic clips, they test the plumbing only)
- Dec 23, the final version, the same 10 clips twice (once with a local server, once with the hosted one): 10 of 20 right.
  - Right both times: open Notepad, turn the volume up, close Notepad, "my sister is visiting next week" (not a command, nothing ran).
  - Right once: search for the weather in Boston, don't close Notepad.
  - Wrong both times: open the calculator, type see you at noon, close the window, write thank you for your help (the word "write" was lost).
  - One wrong reading offered an action: "Look for snow in Boston" in place of the weather. SignOS showed it and asked first. The other nine ran nothing. One of those nine was never noticed as signing.
- Dec 23, one person who does not sign, with a real webcam: opened and closed Notepad with typed commands and answered with a held thumb. It worked.
- This is why the words and the action always show before anything runs.
- Avatar clips are not real signers. We do not know how well this works for a real person signing.

## Accessibility checks
- axe-core on 47 screens in the light theme: 0 problems, WCAG 2.2 AA rules.
- Looked at by hand: Windows high contrast colors, 200% zoom, three text sizes, reduced motion.
- Not done: a real screen reader, and any test with a Deaf person.

## Why it matters: evidence from Deaf participants
Tran, DeVries, Seita, Kushalnagar, Glasser and Vogler (Gallaudet University), "Assessment of Sign Language-Based versus Touch-Based Input for Deaf Users Interacting with Intelligent Personal Assistants", CHI 2024, https://doi.org/10.1145/3613904.3642094. 23 deaf participants, a home assistant, and a hidden interpreter in place of recognition.
- All but one participant chose ASL as an input method they would want. Fewer than 10% would choose voice.
- Usability scores: ASL 71.6, Tap to Alexa 61.4, phone apps 56.3. The differences between pairs were not statistically significant, and the authors say the study "did not confirm that ASL is preferred over touch-based input methods". Say so if we quote the scores.
- Participants rated backup input methods and visual feedback as important. SignOS has typing, buttons, a thumb and the words on screen.
- The authors conclude that ASL "needs to be considered as an option". They studied a home assistant, not a PC, and not SignOS.

## Related work, so we never claim to be first
- FastASL (https://devpost.com/software/fastasl): a hackathon app that runs a Mac in ASL, with an agent choosing the actions. We only saw a search summary, because the page refuses automated reading. Read it by hand before writing the "Which parts are new?" answer.
- SignPC (https://github.com/eric-vo/signpc): webcam mouse control and fingerspelled typing.
- A UC Berkeley report from 2022 (EECS-2022-131): ASL gestures as shortcuts for common computer commands.
- What to stress in place of "first": the avatar signs every question back, nothing risky runs without a Yes, a fixed list of actions, words you can fix before anything runs, undo, and live Sign-Speak recognition with no model of our own.
