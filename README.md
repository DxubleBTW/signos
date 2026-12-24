<img src="assets/icon.svg" width="64" height="64" alt="">

# SignOS

Use your computer in your own language.

SignOS is a Windows app that lets a person who signs ASL run their PC by signing to the webcam. A slim bar on the screen shows the words Sign-Speak recognized and the one action SignOS will take, and a signing avatar signs that action back.

![The SignOS bar asks "Close Notepad?" and warns that unsaved work may be lost. It has a large Yes button and a No button, and an avatar signs the question.](docs/images/question.png)

*The bar with a question open. The signer in both pictures is an avatar, not a person.*

This is an entry for the Sign-Speak IRIS 5 Hackathon.

## Why

Windows can be run by voice. That does not help someone who signs. In a [CHI 2024 study at Gallaudet University](https://doi.org/10.1145/3613904.3642094), all but one of 23 deaf participants said they would want ASL as a way to talk to a home assistant, and fewer than 10% would choose voice. They also asked for a backup way to give commands and for visual feedback. SignOS has typing, buttons and a thumb for the first, and shows the words and the action for the second. That study was not about SignOS.

## How one command works

1. The user presses Control+Alt+S. The SignOS server asks Sign-Speak for a client secret that works for one call, and the app opens a WebRTC call to Sign-Speak with the webcam.
2. The user signs. The recognized words appear while they sign.
3. Signing stops. Sign Activity Detection and hand tracking on the PC notice this, and the final words appear.
4. SignOS turns the sentence into one action. It tries, in this order: a yes or no answer (only while a question is open), the user's own shortcuts, the built-in rules, how the hands moved, then Claude if "Ask Claude" is on.
5. The bar shows the words, the action and any warning, and the avatar signs the action.
6. An ordinary action runs after a 5 second countdown (0 to 30 in settings; 0 means always wait for Yes). A risky action waits for Yes. Editing the words or signing again stops the countdown. No drops the action.
7. SignOS runs the action, shows one plain sentence about the result, and listens again.

The user can also type a sentence instead of signing. To answer a question, the user can sign yes or no, hold a thumb up or down for one second, press a button, or use the keyboard. The thumb is read on the PC by MediaPipe Hand Landmarker. It is a plain gesture, not ASL.

## It learns how you sign

Recognition gets words wrong, so SignOS does not rely on the words alone. While the user signs, the app follows 21 points on each hand on the PC. If the words make no command, SignOS compares that movement with commands it has seen before and asks, for example, "Show the desktop?". A match by movement always waits for Yes.

It comes with one example of each of 46 commands, signed by an avatar. It learns the user's own signing in two ways:

- On the **Teach** page the user signs a command once. This needs no access code and uses no credits.
- When the words are wrong, the user fixes them or picks one of the suggestions. After Yes and a successful action, SignOS remembers how that sentence was signed.

The examples are points, not video. They stay on the PC, and the user can delete each one. The code is in `src/engine/moves.ts`.

## Try it

The website is at https://signos.signos-app.workers.dev. The [demo video](https://www.youtube.com/watch?v=xSc4sPysUiA) takes two minutes and has captions.

1. Open the [Releases page](../../releases) and download `SignOS-Setup-1.0.0.exe`.
2. Run it. The installer has no paid code-signing certificate, so Windows shows a warning. Choose **More info**, then **Run anyway**.
3. Enter an access code in Settings. Judges find theirs in the submission form.

Typed commands work without a code. If you do not sign, open Settings and go to "Test with a video". An avatar signs those clips, and SignOS marks them "Synthetic test clip" while they play. Test clips need an access code, because Sign-Speak reads them live.

## What you can sign

These are the only kinds of action. The names are yours: any app, site, search, file, window or button. Nothing runs a command line built from words. The examples are English text as Sign-Speak returns it. The exact wording is set in `src/engine/rules.ts`.

| Action | Example sentence | Waits for Yes |
|---|---|---|
| Open an app | "Open Notepad." | No |
| Open a website | "Go to youtube.com." | No. HTTPS only. |
| Search the web | "Search for bus times to Rochester." | No |
| Type text | "Type see you at noon." | Yes. Text can never press Enter. |
| Switch window | "Switch to Chrome." | No |
| Close a window | "Close Notepad." | Yes. Unsaved work may be lost. |
| Change volume | "Turn the volume up." / "Mute." | No |
| Set volume | "Set the volume to 30." | No |
| Open a file | "Open the file budget." | No. Only from Desktop, Documents, Downloads, Pictures, Videos and Music. Never a file that can run code, such as `.exe` or `.bat`. |
| Draft an email | "Email Sam that I will be late." | No. It opens a draft. SignOS never sends email. |
| Press or click something on screen | "Click Reply." / "Press the Sign in button." | Yes. The bar shows its real name first. |
| Search inside a site, or get directions | "Play cooking videos on YouTube." | No |
| Open a page of the Windows settings (17 pages) | "Open Bluetooth settings." | No |
| Open a folder of yours | "Open my downloads." | No |
| Keys that only look or move: copy, cut, select all, redo, find, arrows, next and previous field, scroll, top and bottom of the page, back, forward, refresh, tabs, zoom, full screen, minimize, maximize, left or right half | "Zoom in." / "Next tab." | No |
| Keys for Windows itself: show desktop, all windows, Start, screenshot, live captions, play or pause, next and previous song | "Pause the video." | No |
| Press a key: paste | "Paste." | Yes |
| Press a key: Enter | "Press Enter." | Yes |
| Press a key: save | "Save." | Yes |
| Press a key: delete, backspace, print, close a tab, lock the PC | "Close this tab." | Yes |
| Undo | "Undo." | Works for typed text, volume, switching window and opening an app. |

Any action that came from a movement match or from Claude needs Yes, because it is a guess. A shortcut needs Yes whenever the action it maps to does.

## How it uses Sign-Speak

The server (`server/src/app.ts`) holds the API key and calls Sign-Speak at `https://api.sign-speak.com/v1`. The app (`src/realtime/session.ts`) talks to Sign-Speak directly for the call itself.

- **Real-time call over WebRTC.** The server mints a client secret with `POST /realtime/client_secrets`, which expires after 60 seconds if unused. The app then opens the call at `/realtime/calls` with that secret and sends the webcam video. The server ends calls with `DELETE /realtime/calls/{id}`, and also ends any call left open after 10 minutes.
- **Recognition models.** The session asks for `iris.5.glance` to read signs, at 15 frames a second. It asks for `iris.5.glimpse` at 3 Hz for the words that appear while the user is still signing. This is where IRIS 5 fits: both models are IRIS 5 models, and every command starts with them.
- **Sign Activity Detection.** With hands-free on (the default), the session turns on `sign_activity_detection` through the `sign-activity-detection` beta header. SignOS sends `slr.start` with a preroll computed from its own hand tracking, and `slr.stop` when the hands go down, so it can end a sentence that Sign-Speak does not report as finished.
- **Avatar.** The session also asks for the `slg` modality, with one of the avatars `default-female`, `default-male` or `v2-subject-3`. The avatar signs back the action SignOS is about to take, such as "Close Notepad?". The same call carries recognition and the avatar.
- **Translations as the fallback.** If the live call cannot start or fails in certain ways (for example, the waiting room times out, Sign-Speak is overloaded, or the call cannot connect), the app records one sentence and sends it through the server to `POST /sign/translations` with `iris.5.glance`, then polls `GET /sign/translations/{id}`. This path is slower.
- **Feedback.** If "Send corrections" is on (it is off until the user turns it on), the server forwards the corrected words and a rating to `POST /feedback`.
- **Usage.** Before it opens a session, the server reads `GET /usage` so it can stay inside a daily and a total credit budget. While a call is open it looks again every minute, and ends the call once the budget is gone.

Claude (`claude-haiku-5-5`) is only the last step. The server calls it for a sentence the shortcuts and rules do not understand, and only when "Ask Claude" is on.

Notes for Sign-Speak from building this are in [docs/SUBMISSION-NOTES.md](docs/SUBMISSION-NOTES.md).

## How it is built

```mermaid
flowchart LR
  App["SignOS app<br/>Electron, TypeScript<br/>on the user's PC"]
  Server["SignOS server<br/>Cloudflare Worker<br/>holds both API keys"]
  SS["Sign-Speak"]
  Claude["Claude (Anthropic)"]

  App -- "access code: ask for a session" --> Server
  Server -- "client secret for one call" --> App
  App -- "WebRTC call: camera video, words, avatar" --> SS
  App -- "sentence the rules do not understand" --> Server
  Server --> Claude
  App -- "recorded sentence, corrections" --> Server
  Server -- "makes client secrets, forwards recordings and corrections" --> SS
```

The Sign-Speak and Anthropic API keys live only on the SignOS server. They are not in the app, the repository or the installer. The app holds the user's access code, encrypted for the current Windows user, and the client secret for one call. `npm run dist` searches every file in the installer for a key before it finishes.

The server also limits use: sessions per access code per day, a daily and a total Sign-Speak credit budget, and a $4 budget for Claude. At the Claude limit the server answers `budget_reached`, and the built-in rules keep working.

## Safety and privacy

- Nothing runs before the user sees the words and the action. They can edit or drop it. Editing shows a new action and never runs it straight away.
- An action needs Yes if it sends, deletes, buys or overwrites, or if it came from a movement match or from Claude. SignOS decides this itself and ignores anything the model says about safety.
- The rules match only the whole sentence. A sentence with "don't", "never" or "not" never becomes an action through the rules, and two commands joined together are not matched.
- Typing and key presses go to the window named on screen, or the action fails with a message.
- Camera video goes to Sign-Speak while the user is listening. SignOS never opens the microphone.
- The text of one sentence goes to Anthropic through the server, only when "Ask Claude" is on and neither the rules nor the movement gave an action.
- SignOS sends no screenshots, file lists or window lists. The text the avatar signs can include a window title or file name.
- The history holds the last 100 commands in memory and is gone when SignOS closes. The server logs event names, token counts, costs and status codes. It never logs a sentence.
- Sign-Speak and Anthropic keep what they receive under their own terms. SignOS cannot shorten that.

The full list is in [docs/SPEC.md](docs/SPEC.md).

## What was tested and what was not

The developer does not know ASL. No Deaf person or other signer has tested SignOS. Every recognition result below comes from synthetic clips, where a generated Sign-Speak avatar signs and no person does. These tests check the plumbing. They do not show how well SignOS works for a real person signing.

Measured on December 23, 2026, on a home connection, with synthetic clips:

- Signing stopped to final words: median 2.0 seconds over 15 sentences (range 1.4 to 5.1 seconds).
- Final words to action shown: 6 ms when the built-in rules know the sentence.
- Action shown to avatar signing: median 2.5 seconds over 6 questions.
- Live, through the finished app: 24 clips of sentences and avatars that were kept out of development. 16 of 19 commands ended in the right action, and SignOS left all 5 ordinary sentences alone. Three commands went wrong. "Open Netflix" was read as "Open the door" and ran nothing. "Search for flights to New York" became a search for "the airport", and an email to Maria became one to Mary.
- The same kind of sentences in a larger set, 27 commands signed by two avatars each: 25 of 54 right (46%) from the words alone, 48 of 54 (89%) with the movement examples that come with SignOS, and 49 of 54 (91%) after each command was taught once. Wrong actions offered fell from 8 to 4. All 16 ordinary sentences were left alone. We read this set twice: the limits for a match were widened in between, using other clips.
- All avatars come from the same Sign-Speak generator, so they sign more alike than people do. Expect lower numbers for a real person before teaching.
- An earlier version, without movement matching, got 10 of 20 readings right on 10 older clips.
- Claude fallback: 10 of 10 test sentences right, $0.0011 for all ten.
- Hand tracking on the PC: 18.4 to 19.6 frames a second on 19 test clips. No false thumb answer in any of the 19 clips. The longest accidental thumb was 0.2 seconds of the 1 second needed.
- One person who does not sign, with a real webcam, opened and closed Notepad with typed commands and answered with a held thumb. The same person then copied commands from the avatar on the Teach page. "Make it louder" and "Copy this" worked. They found the others too hard to copy.
- Keys: 38 of the 47 keys were pressed in a test window on a real PC and arrived as the right key or moved the window to the right place. The Start menu and the list of windows opened too, and so did a settings page and a folder. In that run, show desktop, screenshot, live captions, the three music keys and locking the PC were not pressed for real.
- Buttons by name: in a test web page and a classic Windows form, all 7 buttons, links and boxes were found and pressed on a real PC, about half a second each. A disabled button and a hidden one were left out.
- Accessibility: axe-core found 0 problems at the WCAG 2.2 AA rules on 51 screens in two themes. Windows high contrast colors, 200% zoom, three text sizes and reduced motion were checked by hand.

Not tested:

- Any use by a Deaf person or a person who signs.
- A real screen reader.
- Any version of Windows except Windows 11.
- A screen that Windows scales above 100%.

## Run it from source

You need Windows and Node 22 or newer.

The server needs two keys. Set them as `SIGN_SPEAK_API_KEY` and `ANTHROPIC_API_KEY`, and set `ACCESS_CODES` to a comma-separated list of `label:code` entries (each code at least 8 characters). `.env.example` lists the key names. Keep the values out of the repository.

```sh
# the server, on http://127.0.0.1:8787
cd site && npm ci && npm run build   # the server also serves the website
cd ../server
npm ci
npm run dev          # wrangler dev; reads local variables from server/.dev.vars

# the app, from the repository root
npm ci
npm run dev          # in dev builds the app talks to http://127.0.0.1:8787

# checks
npm run typecheck
npm test             # unit tests; they make no network calls to Sign-Speak or Anthropic
cd server
npm test

# the installer, written to release/
SIGNOS_SERVER_URL=https://your-server.example.workers.dev npm run dist   # PowerShell: $env:SIGNOS_SERVER_URL = "..."; npm run dist
npm run dist -- --local                                                  # test build that uses 127.0.0.1:8787
```

`npm run dist` writes `SignOS-Setup-<version>.exe`.

## Repository

- `src/main`, `src/preload`, `src/renderer`: the Electron app.
- `src/realtime`: the call with Sign-Speak and hand tracking.
- `src/engine`: shortcuts, rules, actions and undo.
- `server`: the SignOS server.
- `site`: the project website. See [site/README.md](site/README.md).
- `docs`: [SPEC.md](docs/SPEC.md), [SUBMISSION-NOTES.md](docs/SUBMISSION-NOTES.md) and [DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md).
