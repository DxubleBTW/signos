# Design

## The idea

One blue ribbon runs down the whole first page. It is the SignOS answer to a hand line: wherever an orange fingertip line goes first, the ribbon follows. It pours out of the first screen, carries the avatar, frames the question, holds the sentences, ties a knot at "Don't", hangs from your hand and fills the last screen. The visitor does one thing in each scene, and the ribbon answers.

**The moment to remember:** you draw a loop on the first screen to get in, and at the end the page draws your own line around the Download button.

## The first page

| # | Scene | What the visitor does | Without a mouse |
|---|---|---|---|
| 1 | Use your computer in your own language | Draws a loop. The hand signs by itself, then follows the pointer. | "Start" draws the loop |
| 2 | Sign to your webcam. | Drags along the ribbon to move the avatar through a real sign | A slider with arrow keys |
| 3 | It can misread, so it asks first. | Holds Yes for a second and a blue line closes around the bar. This is a real wrong reading that the movement put right. | A click, Enter, Escape |
| 4 | Now you drive. | Throws a sentence at the pretend desktop | A click or Enter |
| 5 | Don't close Notepad | Pulls the word out, and the knot comes loose | A click or Enter |
| 6 | Your turn. | Holds the ribbon with their own hand, by webcam or pointer | Works by itself |
| 7 | Your hands. Your line. | Sees their loop again and downloads, or goes to the live test | "Draw it again" |

## The other pages

- `/details` has everything in full: commands to run, test results, privacy, studies, install. In the results, a line of 54 pieces shows every try, and a pad takes one drawn line and knows it again with the app's own matching code (`../src/engine/moves.ts`).
- `/live` is the last tab. It runs the app's own controller and call code in the browser. Actions only touch a pretend desktop.

## Look

- Every color, font size, corner, shadow and curve is in `src/styles/tokens.css`. A test fails if a color shows up anywhere else. The canvases ask for the same tokens.
- Near-white surfaces, near-black text, one blue. Orange is only for the line that follows a hand.
- The bar has the words, buttons and spacing of the app (`../src/renderer/overlay`). The Yes button takes its words from the app's code.
- Buttons have 10 px corners. No pills, no gloss, no blobs.
- Hanken Grotesk, bundled (OFL). In a side by side test it sat closest to Segoe UI Variable, the font in the app.

## Motion

- Scrolling is never taken over. The page is a tall column with one sticky view, and the scroll position moves a camera over the scenes.
- The hand line and the ribbon are two canvases drawn in one loop (`src/thread/frame.ts`), which sleeps when nothing moves.
- The avatar's hands and lines are real points from the app's hand tracker, read from synthetic clips (`src/data/hands.json`, `src/data/traces.json`).
- The Motion switch in the header stops everything. It starts off for people whose system asks for less. The page is then a plain column with a still ribbon. Low windows and browsers without scripts get the same column.
- Nothing is told by motion alone, and nothing by sound.

## How it is built

- React and Astryx (Button, TextInput, Switch) on a SignOS theme that is built to plain CSS. No animation library.
- All three pages are turned into HTML at build time, so the text is there before any script.
- The simulation runs the app's own rules from `../src/engine`. It cannot drift from the app.
- The hand tracker (22 MB) loads only after a camera button.
- Everything comes from our own host, under a strict content policy (`public/_headers`). Only `/live` talks to others: the SignOS server and Sign-Speak.
