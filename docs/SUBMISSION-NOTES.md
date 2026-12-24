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
- Claude fallback: 10 of 10 test sentences right, $0.0011 for all ten.

## Hand tracking on the PC (MediaPipe Hand Landmarker, runs locally, no video leaves for it)
- 18.4 to 19.6 frames a second on 19 test clips, in a worker, so the window never freezes.
- It ends sentences when the hands go down, finds where a sentence began, draws the hands on the picture, warns when a hand leaves the picture, and reads a held thumb as Yes or No.
- Thumbs up and down is a plain gesture. We do not call it ASL.
- No false thumb answer in any of the 19 clips. The longest accidental thumb was 0.2 s of the 1 s needed.

## Accuracy with movement matching (synthetic clips, Dec 23, 2026)
A sentence counts as right when the app offers the right action. `tools/accuracy` repeats it.
- Held-back set: 27 commands, two avatars each (v2-subject-1, 2 and 3), and 16 ordinary clips. The sentences were written before any of them was read.

| What SignOS used | Commands right | Wrong action offered | Ordinary sentences left alone |
|---|---|---|---|
| Words alone (rules, then Claude) | 25 of 54 (46%) | 8 | 16 of 16 |
| And the 46 examples that come with SignOS, from another avatar | 48 of 54 (89%) | 4 | 16 of 16 |
| And each command taught once by the same avatar | 49 of 54 (91%) | 4 | 16 of 16 |

- We read this set twice. The first time, with stricter limits, the last two rows were 45 and 49. The limits were then widened on the tuning set, because live tracking gives fewer pictures a second than a file does.
- Live through the real app and the real service, 24 held-back clips: 16 of 19 commands right (84%), 5 of 5 ordinary sentences left alone. The first 8 of these clips were also run before the limits were widened, and gave 2 of 6 commands. The other 16 were picked at random and run once (11 of 13).
- In a copy of the tuning set made as rough as live tracking, movement alone was sure and right in 115 of 152, sure and wrong in 1, and had the right command among its three suggestions in 22 more.
- One person who does not sign, with a real webcam, Dec 23: they copied commands from the avatar on the Teach page. "Make it louder" and "Copy this" worked. They found the other commands too hard to copy. This shows that teaching works with real hands and a real camera. It says nothing about someone who signs ASL.
- Limits of these numbers: every signer in them is an avatar from the same generator, so they sign more alike than people do. No person who signs has tried it.

## Live checks before movement matching (synthetic clips, they test the plumbing only)
- Dec 23, the same 10 clips twice (once with a local server, once with the hosted one): 10 of 20 right.
  - Right both times: open Notepad, turn the volume up, close Notepad, "my sister is visiting next week" (not a command, nothing ran).
  - Right once: search for the weather in Boston, don't close Notepad.
  - Wrong both times: open the calculator, type see you at noon, close the window, write thank you for your help (the word "write" was lost).
  - One wrong reading offered an action: "Look for snow in Boston" in place of the weather. SignOS showed it and asked first. The other nine ran nothing. One of those nine was never noticed as signing.
- Dec 23, one person who does not sign, with a real webcam: opened and closed Notepad with typed commands and answered with a held thumb. It worked.
- This is why the words and the action always show before anything runs.
- Avatar clips are not real signers. We do not know how well this works for a real person signing.

## Accessibility checks
- axe-core on 51 screens in the light and nord themes: 0 problems, WCAG 2.2 AA rules.
- Looked at by hand: Windows high contrast colors, 200% zoom, three text sizes, reduced motion.
- Not done: a real screen reader, and any test with a Deaf person.

## Why it matters: evidence from Deaf participants
Tran, DeVries, Seita, Kushalnagar, Glasser and Vogler (Gallaudet University), "Assessment of Sign Language-Based versus Touch-Based Input for Deaf Users Interacting with Intelligent Personal Assistants", CHI 2024, https://doi.org/10.1145/3613904.3642094. 23 deaf participants, a home assistant, and a hidden interpreter in place of recognition.
- All but one participant chose ASL as an input method they would want. Fewer than 10% would choose voice.
- Usability scores: ASL 71.6, Tap to Alexa 61.4, phone apps 56.3. The differences between pairs were not statistically significant, and the authors say the study "did not confirm that ASL is preferred over touch-based input methods". Say so if we quote the scores.
- Participants rated backup input methods and visual feedback as important. SignOS has typing, buttons, a thumb and the words on screen.
- The authors conclude that ASL "needs to be considered as an option". They studied a home assistant, not a PC, and not SignOS.

## Related work, so we never claim to be first
- FastASL (https://devpost.com/software/fastasl, Cal Hacks 13.0): a Mac overlay with its own signing models for single signs. An agent picks from 19 tools. It has a confirm card that a thumb up or a fist answers, live English captions in FaceTime, and hand shapes that the user ties to tasks. So confirm cards, thumb answers and custom gestures are not new, and we should not say they are.
- SignPC (https://github.com/eric-vo/signpc): webcam mouse control and fingerspelled typing.
- A UC Berkeley report from 2022 (EECS-2022-131): ASL gestures as shortcuts for common computer commands.
- What differs in SignOS, from what their page says: it runs on Windows, Sign-Speak reads whole sentences live, an avatar signs each question back, there is a fixed list of actions and no agent, the words can be fixed before anything runs, and it learns how one person signs a whole command.
