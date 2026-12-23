# Design plan

## The idea

One jelly hand lives on the page. It is the hand from the app icon, in real 3D. It moves from section to section, changes pose and answers the visitor. Around it are soft balls that have weight.

**The one moment to remember:** press "Wave at your camera" and the jelly hand becomes your hand. Your fingers bend its fingers and push the balls around. Hold a thumb up for a second and the page takes it as Yes, with the same code the app uses. It runs in the browser and nothing is uploaded. The page says plainly that this is hand tracking and not sign reading. Without a camera, buttons pose the hand and the mouse pushes the balls.

## Sections, in order, with the question each one answers

| # | Section | Question | What moves | Ground |
|---|---|---|---|---|
| 1 | Hero: "Use your computer in your own language." | What is this? | Balls rain in, land on the headline, get pushed and thrown. The hand leans to the pointer and takes a high five. Letters squash under the pointer. | Plum |
| 2 | What Windows takes today | Why does it exist? | One very large sentence fills with color as you read down | Plum, continued |
| 3 | Try it | What does it feel like? | The hand hops into a working copy of the SignOS window. Words arrive, a question comes up, the pretend desktop reacts. | Berry |
| 4 | One sentence, start to finish | How does it work, and how long does it take? | Scroll-told. Hands from a tracked test clip, words, action, answer, window. The time bar is to scale. | Peach (light) |
| 5 | What you can sign | What can it do, and what asks first? | Sentences to press. Each one runs in the window of section 3. | Orange |
| 6 | Wave at your camera | Can I play with it? | The memorable moment | Deep plum |
| 7 | Ten sentences, five right | How often is it wrong? | Ten jellies: five whole, one that asked, four that ran nothing | Berry |
| 8 | Where your video goes | Is it private? | Drops travel from the PC to who gets them | Peach (light) |
| 9 | No Deaf person has tested this yet | Can I trust it? | Still on purpose | Plum |
| 10 | Demo video | Can I watch it? | A slot, or a plain note until the video exists | Plum, continued |
| 11 | Install | How do I get it? | A copy of the Windows warning, with the two clicks shown | Orange |
| 12 | End | What next? | The hand waits for a high five over a last pit of balls | Deep plum |

## Motion

- Things arrive with a spring: past the mark, then back. Things leave with a plain ease.
- Edges between sections are soft and slosh with the speed of the scroll.
- Only one section is pinned (4). The scroll wheel is never taken over.
- One switch in the header stops all motion. It starts off for people whose system asks for less motion. Off means: balls lie still, the hand holds its pose, the story becomes a plain list.
- Nothing is told by motion or sound alone.

## Color

Taken from the app's `base.css`: plum ground `#703355` to `#96506e`, cream text `#fff6ea`, words in soft yellow `#ffe6ab`, jelly in yellow, pink and cream, plum ink `#4f1a38` on every jelly. The light ground is the app's own light theme (peach). Orange is the yellow and pink jelly grown to full width. No white pages, no teal, no blue.

## Type

- DynaPuff for the few big lines. Its width and weight axes are what lets letters squash.
- Atkinson Hyperlegible Next for everything that is read. Body text is at least 18 px.
- Text is set to the left. Nothing important is only in a picture.

## How it is built

- React with Astryx components on a custom SignOS theme. Plain CSS for the jelly.
- One WebGL2 canvas for the whole page, written by hand, with no 3D library. The hand is ray marched inside its own small rectangle. If WebGL is missing, a drawn hand takes its place and everything still works.
- The page is rendered to HTML at build time, so the text is there before any script runs.
- The simulation runs the app's real rule code from `src/engine`. Hand tracking and its model load only after the camera button is pressed.
- Self-hosted everything, so a strict content policy works.
