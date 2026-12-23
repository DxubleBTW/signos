# SignOS specification

Use your computer in your own language.

## The problem and who it is for

A Windows PC can be run with a keyboard, a mouse or a voice. It cannot be run by signing. A Deaf person who signs ASL has to switch to written English to tell the computer what to do.

SignOS is for Deaf and hard of hearing adults who sign ASL and use a Windows PC. They sign a command to the webcam, and SignOS carries it out.

[DATA NEEDED: number of ASL signers in the US, with a source.]
[DATA NEEDED: what Deaf users say they want from a tool like this, from real conversations.]

## What it does

SignOS is a small overlay window. It shows the camera, the words Sign-Speak recognized, and the one action SignOS will take. A signing avatar signs the action back. Ordinary actions run after a short countdown. Risky actions wait for Yes.

The user can also type a sentence instead of signing. Typing works without a camera or a connection to Sign-Speak.

Control+Alt+S starts and stops listening from anywhere. With hands-free on (the default), Sign-Speak's Sign Activity Detection notices when the user starts and stops signing, so no key is needed for each sentence.

## The core loop

1. **Listen.** The user presses the hotkey. The SignOS server mints a one-session Sign-Speak client secret, and the overlay opens a WebRTC call to Sign-Speak. If the session waits in Sign-Speak's waiting room, the overlay shows its place in the queue.
2. **Sign.** The words appear while the user signs.
3. **Read.** When signing stops, the final words appear.
4. **Interpret.** SignOS turns the words into one action, in this order: a yes or no answer (only while a question is open), the user's shortcuts, the built-in rules, then Claude if it is on.
5. **Check.** The overlay shows the words, the action, any warning, and who worked it out. The avatar signs the action.
6. **Decide.** An ordinary action runs after 5 seconds (0 to 30 in settings; 0 means always wait for Yes). A risky action waits for Yes. Editing the words or signing again stops the countdown. No drops the action.
7. **Run.** SignOS does the action, shows one plain sentence about the result, and listens again.

## Actions

These are the only actions. Nothing runs a command line built from words. The examples are English text as recognition returns it. The exact wording is set in `src/engine/rules.ts`.

| Action | Example sentence | Needs Yes |
|---|---|---|
| Open an app | "Open Notepad." | No. Undo closes the new window, after Yes. |
| Open a website | "Go to youtube.com." | No. HTTPS only, known names or a plain domain. |
| Search the web | "Search for bus times to Rochester." | No |
| Type text | "Type see you at noon." | Yes if the window is a terminal, the Run dialog, or has no known title. Otherwise no. Text can never press Enter. |
| Switch window | "Switch to Chrome." | No |
| Close a window | "Close Notepad." | Yes. Unsaved work may be lost. |
| Change volume | "Turn the volume up." / "Mute." | No |
| Set volume | "Set the volume to 30." | No |
| Open a file | "Open the file budget." | No |
| Draft an email | "Email Sam that I will be late." | No. It is only ever a draft. SignOS never sends email. |
| Press a key: copy, paste, select all, escape, scroll up, scroll down, go back, new tab, show desktop | "Scroll down." | No |
| Press a key: Enter | "Press Enter." | Yes. It may send a message or submit a form. |
| Press a key: save | "Save." | Yes. It may overwrite a file. |
| Undo | "Undo." | Works for typed text, volume, switching window and opening an app. |

Any action that Claude worked out needs Yes, because it is a guess. A shortcut needs Yes whenever the action it maps to does.

## Safety rules

- An action needs Yes if it sends, deletes, buys or overwrites, or if Claude worked it out. SignOS decides this itself and ignores anything the model says about safety.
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
| The text of one sentence | SignOS server, then Anthropic (Claude) | Only when shortcuts and rules do not understand it and "Ask Claude" is on |
| The text the avatar signs, such as "Close Notepad?" | Sign-Speak | When the avatar is on |
| A recorded video of one sentence | SignOS server, then Sign-Speak | Only on the slower record-then-translate path |
| Corrected words and a rating | SignOS server, then Sign-Speak | Only if "Send corrections" is on. It is off until the user turns it on. |

SignOS sends no screenshots, file lists or window lists. The text the avatar signs can include a window title or file name.

The Sign-Speak and Anthropic API keys stay on the SignOS server. They never reach the PC, the repository, logs or the installer. The app gets a client secret that opens one Sign-Speak call and expires if unused.

[DATA NEEDED: confirm SignOS sends no microphone audio. Sign-Speak needs an audio section in the call, which can be empty.]

Stored on the PC: settings and shortcuts, and the access code, encrypted for the current Windows user.
[DATA NEEDED: whether the history list is saved to disk, where, and for how long.]
[DATA NEEDED: whether recorded sentence files are deleted after translation.]

Stored on the server: counters for sessions per day and for Claude spend.
[DATA NEEDED: whether the server logs sentence text.]
[DATA NEEDED: how long Sign-Speak and Anthropic keep what they receive, from their terms.]

## Limits

- The developer does not know ASL.
- SignOS has not been tested with Deaf signers. The demo uses clips of Sign-Speak's signing avatar as input, not a person.
- Recognition makes mistakes. Sign-Speak's confidence score is relative, not a probability, so SignOS always shows the words.
- The rules read the English text that recognition returns. Signing that translates to unexpected English may not match.
- Windows only.
- Signing needs an internet connection and an access code. Sessions per day are limited.
- Claude stops when the server reaches its budget. The rules still work.
- Hands-free uses Sign Activity Detection, a Sign-Speak preview feature.

[DATA NEEDED: measured time from the end of signing to the action shown, from `tools/latency`.]

## Acceptance checks

Each check passes or fails.

1. With `autoRunSeconds` at 5, "open notepad" shows "Open Notepad" and opens Notepad 5 seconds later. At 0, it waits for Yes.
2. Editing the words during a countdown stops it. The new action is shown and does not run until Yes or a new countdown ends.
3. "close notepad" shows "Close Notepad?" and "Unsaved work may be lost." Nothing closes after 60 seconds with no answer.
4. While that question is open, "yes" closes Notepad and "no" drops it. "yes open chrome" does not count as Yes.
5. "press enter" and "save" always wait for Yes.
6. "type hello" into Windows Terminal or the Run dialog waits for Yes.
7. Text with a line break or other control character is refused and nothing is typed.
8. "don't close notepad" returns unclear and nothing runs.
9. "open chrome and delete my files" is not matched by the rules.
10. An action from Claude always needs Yes, whatever Claude returns.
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
