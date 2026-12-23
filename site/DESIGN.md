# Design

## The idea

A pretend Windows desktop goes through the whole page, and SignOS is a slim bar at the bottom of it. The bar listens, the words arrive, the bar grows into a card with one question, someone says yes, and a window closes. Visitors first watch that, then scroll through it, then do it themselves.

**The moment to remember:** press "Answer with your own thumb", hold a thumb up to your own camera for a second, and the pretend desktop takes it as Yes. This is the app's own hold rule. It runs in the browser and nothing is uploaded. The page says that it finds a hand and does not read signs.

## Sections, with the question each one answers

| # | Section | Question | What moves |
|---|---|---|---|
| 1 | Use your computer in your own language | What is this? | The bar plays one whole sentence by itself. On scroll the desktop slides over the headline and fills the window. |
| 2 | One sentence, in five steps | How does it work? | Scroll drives it, both ways. The view moves in for the words and the thumb and out for the window. |
| 3 | Voice control needs speech. SignOS takes ASL. | Why does this matter to Deaf people? | One desktop gets the same command twice. A voice prompt waits and gets nothing. Then the bar takes it in ASL and Notepad opens. The studies are open in a window beside it, always readable. |
| 4 | Now you drive | What does it feel like? | Everything the visitor does: chips, a typed command, Yes, No, Undo, the countdown, their own thumb |
| 5 | What you can sign | What can it do, and what asks first? | A small desktop beside the list shows the question for the sentence you are at |
| 6 | Sign reading makes mistakes, so SignOS asks first | How often is it wrong, and who tested it? | The sentences come in one by one |
| 7 | Where your camera picture goes | Is it private? | Lines grow. A longer line means more stops. |
| 8 | Demo video | Can I watch it? | Hidden until there is a video |
| 9 | Install it | How do I get past the Windows warning? | A practice copy of the warning |
| 10 | One last question | What next? | The bar asks "Download SignOS?" in the evening |

## Look

- Every color, font size, corner, shadow and curve is in `src/styles/tokens.css`. A test fails if a color shows up anywhere else.
- Near-white surfaces, near-black text, one blue for the main action. Orange is only for the line that follows the hand.
- The bar has the words, buttons and spacing of the app (`../src/renderer/overlay`). The Yes button takes its words from the app's code.
- Buttons have 10 px corners, the card 18 px. No pills, no gloss.
- Hanken Grotesk, bundled (OFL). In a side by side test it sat closest to Segoe UI Variable, the font in the app.
- Left out: the plum Jelly look, pink, green, 3D hands, poster headlines, sound waves.

## Motion

- Only one section is pinned. The scroll wheel is never taken over.
- Things that come in overshoot a little. Things that leave are faster and plain.
- The orange line is a real fingertip path from the app's hand tracker, read from the synthetic clips (`src/data/traces.json`).
- The switch in the header stops all motion. It starts off for people whose system asks for less. The story is then a plain list with a still desktop per step. Low windows, 200% zoom and browsers without scripts get plain sections too.
- Nothing is told by motion alone, and nothing by sound.

## How it is built

- React and Astryx (Button, Heading, Text, Link, TextInput, Switch) on a SignOS theme that is built to plain CSS. The bar and the desktop are plain HTML and CSS, because they copy the app and Windows, not a design system.
- The page is turned into HTML at build time, so the text is there before any script.
- The simulation runs the app's own rule code from `../src/engine`. It cannot drift from the app.
- The hand tracker (22 MB) loads only after the camera button.
- Everything comes from our own host, under a strict content policy (`public/_headers`).
