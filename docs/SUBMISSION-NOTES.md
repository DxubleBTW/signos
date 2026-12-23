# Notes for the submission

Facts to use in the form. Every number here came from a run we can repeat.

## Product feedback for Sign-Speak
- The call setup refuses more than 64 ICE candidates in one PATCH (`invalid_sdpfrag`). The guide does not mention it, and its sample code sends all candidates at once. A PC with five network adapters found about 70, so every call failed until we sent them in batches.
- Sign Activity Detection did not always report `idle` after signing stopped. In one run on a still picture it stayed on `signing` for over 45 seconds, and the interim model kept writing new sentences.
- Good: the event contract matched the docs, `item_id` made partial and final text easy to join, and one call carried recognition and the avatar.

## Measured so far (synthetic clips, Dec 23, 2026, home connection)
- Signing stopped to final words: median 1.5 s over 6 sentences.
- Final words to action shown: 6 ms when the rules know the sentence.
- Action shown to avatar signing: median 0.6 s.
- Claude fallback: 10 of 10 test sentences right, $0.0008 for all ten.
