# SignOS specification

Use your computer in your own language.

## The problem and who it is for

A Windows PC can be run with a keyboard, a mouse or a voice. Windows has no built-in way to run it by signing. A Deaf person who signs ASL has to switch to written English to tell the computer what to do.

SignOS is for Deaf and hard of hearing adults who sign ASL and use a Windows PC. They sign a command to the webcam, and SignOS carries it out.

"Deaf American Sign Language (ASL) users are members of a linguistic and cultural minority group in the United States comprising approximately 250 000 to >500 000 people." ([James and others, Public Health Reports, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC9257506/))

Two studies asked Deaf people to sign commands to a personal assistant. In both, a person read the signs, not software, and neither one tested SignOS.

- Next to Tap to Alexa and smart home apps, "Results indicate a slight usability preference for ASL." ([Tran and others, CHI 2024](https://arxiv.org/abs/2404.14605))
- In a simulated kitchen, "participants significantly preferred ASL over touch-based apps with dirty hands, although not to a larger extent than in comparable previous work with clean hands." ([DeVries and others, CHI 2024 extended abstracts](https://arxiv.org/abs/2404.14610))

## What it does

SignOS is a slim bar at the bottom of the screen that stays on top of other windows. It grows into a card when it has a question. It shows the camera, the words Sign-Speak recognized, and the one action SignOS will take. A signing avatar signs the action back. Ordinary actions run after a short countdown. Risky actions wait for Yes.

The user can also type a sentence instead of signing. Typing works without a camera or a connection to Sign-Speak.

While a question is open, the user can sign yes or no, hold a thumb up or down for one second, press a button, or use the keyboard. The thumb is read on the PC by MediaPipe Hand Landmarker. It is a plain gesture, not ASL.

A test clip can play in place of the camera. It always carries the label "Synthetic test clip". Stop and "Use my camera" both go back to the camera.

Control+Alt+S starts and stops listening from anywhere. With hands-free on (the default), no key is needed for each sentence. Sign-Speak's Sign Activity Detection and hand tracking on the PC notice when the user starts and stops signing.

## The core loop

1. **Listen.** The user presses the hotkey. The SignOS server mints a one-session Sign-Speak client secret, and the overlay opens a WebRTC call to Sign-Speak. If the session waits in Sign-Speak's waiting room, the overlay shows its place in the queue.
2. **Sign.** The words appear while the user signs.
3. **Read.** When signing stops, the final words appear.
4. **Interpret.** SignOS turns the sentence into one action, in this order: a yes or no answer (only while a question is open), the user's shortcuts, the built-in rules, how the hands moved, then Claude if it is on. Movement is compared on the PC with examples that come with SignOS and with ones the user taught.
5. **Check.** The overlay shows the words, the action, any warning, and who worked it out. The avatar signs the action.
6. **Decide.** An ordinary action runs after 5 seconds (0 to 30 in settings; 0 means always wait for Yes). A risky action waits for Yes. Editing the words or signing again stops the countdown. No drops the action.
7. **Run.** SignOS does the action, shows one plain sentence about the result, and listens again.

## Actions

These are the only kinds of action. The names are yours: any app, site, search, file, window or button. Nothing runs a command line built from words. The examples are English text as recognition returns it. The exact wording is set in `src/engine/rules.ts`.

| Action | Example sentence | Needs Yes |
|---|---|---|
| Open an app | "Open Notepad." | No. Undo closes the new window, after Yes. |
| Open a website | "Go to youtube.com." | No. HTTPS only, known names or a plain domain. |
| Search the web | "Search for bus times to Rochester." | No |
| Type text | "Type see you at noon." | Yes. Text can never press Enter. |
| Switch window | "Switch to Chrome." | No |
| Close a window | "Close Notepad." | Yes. Unsaved work may be lost. |
| Change volume | "Turn the volume up." / "Mute." | No |
| Set volume | "Set the volume to 30." | No |
| Open a file | "Open the file budget." | No |
| Draft an email | "Email Sam that I will be late." | No. It is only ever a draft. SignOS never sends email. |
| Press or click something on screen | "Click Reply." / "Press the Sign in button." | Yes. The bar shows its real name first. |
| Search inside a site, or get directions | "Play cooking videos on YouTube." | No |
| Open a page of the Windows settings (17 pages) | "Open Bluetooth settings." | No |
| Open a folder of yours | "Open my downloads." | No |
| Keys that only look or move: copy, cut, select all, redo, find, arrows, next and previous field, scroll, top and bottom of the page, back, forward, refresh, tabs, zoom, full screen, minimize, maximize, left or right half | "Zoom in." / "Next tab." | No |
| Keys for Windows itself: show desktop, all windows, Start, screenshot, live captions, play or pause, next and previous song | "Pause the video." | No |
| Press a key: paste | "Paste." | Yes. It changes what is in the window. |
| Press a key: Enter | "Press Enter." | Yes. It may send a message or submit a form. |
| Press a key: save | "Save." | Yes. It may overwrite a file. |
| Press a key: delete, backspace, print, close a tab, lock the PC | "Close this tab." | Yes |
| Undo | "Undo." | Works for typed text, volume, switching window and opening an app. |

Any action that came from a movement match or from Claude needs Yes, because it is a guess. Words with "not" or "never" in them are never matched by movement. A shortcut needs Yes whenever the action it maps to does.

## Safety rules

- An action needs Yes if it sends, deletes, buys or overwrites, or if it came from a movement match or from Claude. SignOS decides this itself and ignores anything the model says about safety.
- A risky action never runs by itself.
- The user sees the words and the action before anything runs, and can edit or drop them. Editing shows a new action. It never runs straight away.
- A rule must match the whole sentence after polite words ("please", "can you") are removed.
- A sentence with a negation ("don't", "never", "not") never becomes an action through the rules.
- Two commands joined together ("open Chrome and delete my files") are not matched by the rules.
- A yes or no only counts when it is the whole sentence and a question is open.
- Typing and key presses go to the window named on screen, or the action fails with a clear message.
- A weak match between similar names asks or fails. It never picks at random.
- Files open only from Desktop, Documents, Downloads, Pictures, Videos and Music. SignOS never opens a file that can run code, such as `.exe`, `.bat`, `.ps1`, `.msi`, `.lnk` or `.py`.

## Privacy

What leaves the PC:

| What | To whom | When |
|---|---|---|
| Camera video | Sign-Speak, over WebRTC, straight from the PC | While listening |
| The access code | SignOS server | Each time a session starts |
| The text of one sentence | SignOS server, then Anthropic (Claude) | Only when shortcuts, rules and movement do not understand it and "Ask Claude" is on |
| The text the avatar signs, such as "Close Notepad?" | Sign-Speak | When the avatar is on |
| A recorded video of one sentence | SignOS server, then Sign-Speak | Only on the slower record-then-translate path |
| Corrected words and a rating | SignOS server, then Sign-Speak | Only if "Send corrections" is on. It is off until the user turns it on. |

SignOS sends no screenshots, file lists or window lists. The text the avatar signs can include a window title or file name.

The Sign-Speak and Anthropic API keys stay on the SignOS server. They never reach the PC, the repository, logs or the installer. The app gets a client secret that opens one Sign-Speak call and expires if unused.

SignOS never opens the microphone. The call has an empty audio section because Sign-Speak needs one.

Stored on the PC: settings and shortcuts, and the access code, encrypted for the current Windows user.
How the user's hands moved in a taught command, as 21 points for each hand and not as video. It is never sent. The user can delete each one on the Teach page, and turn off learning from a Yes in Settings.
The history holds the last 100 commands in memory and is gone when SignOS closes. A recorded sentence stays in memory and is never written to disk.

Stored on the server: counters for use per day and for spending. The server logs event names, which access code was used, token counts, costs and status codes. It never logs a sentence.

Sign-Speak and Anthropic keep what they receive under their own terms. SignOS cannot shorten that.

## Limits

- The developer does not know ASL.
- SignOS has not been tested with Deaf signers. The demo uses clips of Sign-Speak's signing avatar as input, not a person.
- Recognition makes mistakes. Sign-Speak's confidence score is relative, not a probability, so SignOS always shows the words.
- The rules read the English text that recognition returns. Signing that translates to unexpected English may not match.
- Windows only.
- Signing needs an internet connection and an access code. Sessions per day are limited.
- Claude stops when the server reaches its budget. The rules still work.
- Hands-free uses Sign Activity Detection, a Sign-Speak preview feature.

Measured on December 23, 2026 with synthetic clips on a home connection: 2.0 seconds from the end of signing to the final words (median of 15 sentences), and 6 ms from there to the action when the built-in rules know the sentence.

## Acceptance checks

Each check passes or fails.

1. With `autoRunSeconds` at 5, "open notepad" shows "Open Notepad" and opens Notepad 5 seconds later. At 0, it waits for Yes.
2. Editing the words during a countdown stops it. The new action is shown and does not run until Yes or a new countdown ends.
3. "close notepad" shows "Close Notepad?" and "Unsaved work in this window may be lost." Nothing closes after 60 seconds with no answer.
4. While that question is open, "yes" closes Notepad and "no" drops it. "yes open chrome" does not count as Yes.
5. "press enter" and "save" always wait for Yes.
6. "type hello" always waits for Yes, and the full text is shown first.
7. A sentence with a line break or other control character inside it is refused and nothing is typed.
8. "don't close notepad" returns unclear and nothing runs.
9. "open chrome and delete my files" is not matched by the rules.
10. An action from Claude or from a movement match always needs Yes, whatever Claude returns.
11. A shortcut mapped to closing a window still asks for Yes.
12. Opening a `.exe`, `.bat`, `.ps1` or `.lnk` file fails. Files outside the six folders are not found.
13. "email sam that i will be late" opens a draft and sends nothing.
14. With two windows of similar names and a weak match, SignOS asks or fails.
15. If the target window closes before the action runs, typing fails with a message and no keys go elsewhere.
16. Dropping the network mid-sentence shows a message, and listening can start again.
17. Undo after typed text, a volume change, a window switch or opening an app restores the earlier state.
18. Whenever a generated clip plays, the overlay shows "Synthetic test clip".
19. "Send corrections" is off on a fresh install, and sending a correction fails while it is off.
20. A search of the renderer bundle, installer and logs finds no Sign-Speak or Anthropic key.
21. The automated tests pass with no network calls to Sign-Speak or Anthropic.
22. The server refuses Claude calls with `budget_reached` once spend reaches $4.
