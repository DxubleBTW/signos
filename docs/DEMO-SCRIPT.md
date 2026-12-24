# SignOS demo script

Length: 2 minutes 45 seconds at most. The hackathon limit is 3 minutes.

Pitch line: "Use your computer in your own language."

## Ground rules for this video

- The video must make sense with the sound off. Every spoken line is also burned in as a subtitle, and an SRT file with the same text is uploaded with the video.
- Narration is optional. If it is recorded, it says exactly the subtitle text and nothing more.
- No music. The only sound is the narrator, or silence.
- Every input clip in this video is a generated clip of Sign-Speak's signing avatar. Whenever one plays, the picture shows the label "Synthetic test clip". The video says this openly in shot 3.
- Everything in the app is real output. Do not type words into the transcript to fake a recognition result. Do not speed up footage. If a wait is cut, show "Cut: N seconds removed" on screen for the length of the cut.
- The bar sits at the bottom of the screen, so subtitles go at the top of the frame, or in a strip under the recording. They never cover the bar.

## Shots

"On-screen caption" is a title or label placed on the picture. "Subtitle" is what the narrator says, shown as a subtitle in every shot.

| # | Time | What is on screen | On-screen caption | Subtitle (narrator) |
|---|---|---|---|---|
| 1 | 0:00-0:07 | A Windows desktop. A keyboard and mouse on a desk, then the Windows Voice Access bar. | "Keyboard. Mouse. Voice." | "You can run a Windows PC with a keyboard, a mouse or your voice." |
| 2 | 0:07-0:14 | The same desktop. The SignOS bar comes up at the bottom of the screen. | "SignOS. Use your computer in your own language." | "None of them take sign language. SignOS lets you run Windows by signing in ASL." |
| 3 | 0:14-0:22 | Plain card, dark text on a light background. | "The signer in this video is Sign-Speak's avatar, not a person. No Deaf users have tested SignOS yet." | "The signer you will see is an avatar. No Deaf users have tested SignOS yet." |
| 4 | 0:22-0:38 | The bar at the bottom of an empty desktop. Clip S1 plays in its picture. The bar grows and shows the words, "Open Notepad.", then the question "Open Notepad?" with a 5-second timer that fills the Yes button. The avatar signs the question back. Notepad opens. The bar says the result. | "Synthetic test clip" on the clip. "Live recognition by Sign-Speak" under the words. | "Sign a command. Read the words. Check the action. After 5 seconds it runs." |
| 5 | 0:38-0:48 | Clip S5 plays: "Show the desktop." Sign-Speak returns other words, such as "Let me show you the table." The bar still asks "Show the desktop?", and a small line shows what Sign-Speak read. The cursor clicks Yes. The windows go away. | "Synthetic test clip" on the clip. "The words were wrong. SignOS knew the movement." | "The words came back wrong. SignOS also follows the hands on this PC, so it knew the movement, and it asked." |
| 6 | 0:48-1:12 | Clip S2 plays: "Search for the weather in Boston." The words come back wrong: "Look for snow in Boston." The question shows the wrong search and its timer starts. The cursor clicks the word "snow". The timer stops. "snow" becomes "the weather". A new question shows the right search. The cursor clicks Yes and the browser opens the search. | "Synthetic test clip" on the clip. "Recognition made a mistake." then "Fixed before it ran." | "Recognition makes mistakes. The signer said weather. SignOS read snow. Click the wrong word and the timer stops. SignOS shows the new action first. When a person signs, a Yes also teaches it that movement." |
| 7 | 1:12-1:40 | Notepad is open with a line of text. Clip S3 plays. Words: "Close Notepad." The question: "Close Notepad?" with "Unsaved work may be lost." There is no timer. The avatar signs the question. A clock in the corner shows 10 seconds passing. Nothing closes. Then a real hand on the webcam holds a thumb down for one second. The question goes away. Notepad and its text are still there. | "Synthetic test clip" on the clip. "Waiting for Yes" on the question. "A plain thumb down, read on this PC. It is not ASL." on the thumb. | "Closing a window can lose work, so SignOS waits for Yes. It never runs this by itself. You can sign the answer, or hold a thumb up or down. Here the answer is no, so nothing closes." |
| 8 | 1:40-1:52 | Clip S4 plays. Words: "My sister is visiting next week." The bar says this does not look like something SignOS can do. Nothing opens. | "Synthetic test clip" on the clip. "Not a command. Nothing ran." | "Signing that is not a command runs nothing, such as talking to someone in the room." |
| 9 | 1:52-2:10 | One diagram, left to right: "Your camera" to "Sign-Speak real-time (WebRTC)" to "Words" to "SignOS rules, on your PC (Claude only if the rules do not know, and then it asks Yes)" to "Action". A second arrow from SignOS back to Sign-Speak, labelled "Text for the avatar", and from Sign-Speak to the overlay, labelled "Avatar video". A box above: "SignOS server: makes a one-session client secret. API keys stay here." | "How SignOS uses the Sign-Speak API" | "Your camera goes straight to Sign-Speak's real-time API. Sign-Speak returns the words. SignOS turns them into one action on your PC. Sign-Speak's avatar signs the action back. The API keys stay on our server. The app only gets a secret for one session." |
| 10 | 2:10-2:22 | The settings window. Text size set to Largest. The wait set to "Always wait for my Yes". Two color themes, one after the other. Then a command typed into the bar instead of signed. | "Largest text. 20 color themes. Always wait for Yes. Type instead of sign." | "You can make the text larger, change the colors, make every action wait for Yes, or type a command instead. Corrections go to Sign-Speak only if you turn that on." |
| 11 | 2:22-2:35 | Plain card. | "The developer does not know ASL. SignOS has not been tested with Deaf signers. Recognition makes mistakes. Windows only." | "Honest limits. I do not know ASL. No Deaf signers have tested this. Recognition makes mistakes, so you always see the words first. It runs on Windows only." |
| 12 | 2:35-2:45 | End card with the SignOS icon. | "Install SignOS for Windows: [DATA NEEDED: release URL]. Access code: [DATA NEEDED: how judges and testers get one]. Deaf signers: tell us what fails at [DATA NEEDED: contact address]." "Use your computer in your own language." | "Install SignOS for Windows from the link on screen. If you sign ASL, try it and tell us what fails. Use your computer in your own language." |

Checks on timing: the problem is stated by 0:14. The core loop runs from 0:22 to 0:38. The wrong reading is fixed in shot 6, the risky action waits in shot 7, the avatar signs back in shots 4 and 7, and the Sign-Speak API is shown in shot 9.

Real waits, measured on December 23, 2026 with these clips: 2.0 seconds from the end of signing to the words (1.4 to 5.1), then 2.5 seconds until the avatar signs. Shot 4 has room for that. If a take is slower, keep the real wait and take the time from shots 5 and 10.

## Clips to record

Synthetic input clips, generated with Sign-Speak's signing avatar. Each one plays only with the "Synthetic test clip" label showing.

| Clip | Signed sentence | Used in |
|---|---|---|
| S1 | "Open Notepad." (`open-notepad`) | Shot 4 |
| S2 | "Search for the weather in Boston." (`search-weather`) | Shot 6 |
| S3 | "Close Notepad." (`close-notepad`) | Shot 7 |
| S4 | "My sister is visiting next week." (`not-a-command`) | Shot 8 |
| S5 | "Show the desktop." (`desktop-v2-subject-3`, kept in `out/live-clips`) | Shot 5 |

S1 read right in all 13 saved takes. S3 (2 takes) and S4 (3 takes) read right each time since the timing fixes of December 23, but not before them, so allow for retakes. S2 must produce a real mistake. In 8 checked takes it came back as "Look for snow in Boston." twice. Play it until that happens and record that take. If it does not, use whatever wrong word really comes back and change shot 6 to match. Never fake one.

Do not use these clips, because they read wrong most of the time: `open-calculator`, `type-noon`, `close-window`, `write-thanks`.

Screen recordings, at 1920 by 1080, of the real app:

| Recording | Content | Used in |
|---|---|---|
| R1 | Desktop, keyboard, mouse, Windows Voice Access bar | Shot 1 |
| R2 | The bar coming up over the desktop | Shot 2 |
| R3 | S1 through the full loop, Notepad opening, avatar signing back | Shot 4 |
| R4 | S2, wrong word, one click to fix it, timer stopped, the right search opens | Shot 6 |
| R5 | S3, the question, avatar signing it, 10-second wait, a real thumb down, question dropped | Shot 7 |
| R6 | S4, "not something SignOS can do" message | Shot 8 |
| R7 | Settings panel changes, then a typed command | Shot 10 |
| R8 | S5, the wrong words, the right question, Yes, the desktop | Shot 5 |

Still images and cards:

| Item | Content | Used in |
|---|---|---|
| C1 | Avatar and testing card | Shot 3 |
| C3 | Sign-Speak API diagram | Shot 9 |
| C4 | Limits card | Shot 11 |
| C5 | End card with install link | Shot 12 |

## Pre-recording checklist

Screen and accounts
- [ ] Record in a separate Windows user account with no personal files.
- [ ] Close every window that is not in the script: email, chat, browsers with personal tabs, file explorer.
- [ ] Clear the taskbar of pinned apps that show personal names.
- [ ] Use a plain desktop background.
- [ ] Clear SignOS history before each take.
- [ ] Use a test address for any email draft.

Notifications
- [ ] Turn on Do Not Disturb in Windows.
- [ ] Quit chat and email apps so no pop-ups appear.
- [ ] Turn off Windows update restarts for the recording time.

Keys and secrets
- [ ] No `.env` file, terminal or server dashboard is on screen.
- [ ] The access code field is masked or off screen in every shot.
- [ ] No Sign-Speak or Anthropic key appears anywhere, including window titles and browser tabs.
- [ ] After editing, scrub the whole video frame by frame for keys, codes and personal names.

The app
- [ ] SignOS server is running and the access code works.
- [ ] Sign-Speak credit and the day's session limit are enough for every take.
- [ ] Claude budget on the server is not reached.
- [ ] Avatar is on.
- [ ] Text size is Large or Largest, so the words read at video size.
- [ ] Auto-run is 5 seconds for shots 4 and 6.
- [ ] The "Synthetic test clip" label shows in every frame where a clip plays.

The video
- [ ] No music and no third-party copyrighted material.
- [ ] Watch the whole video with the sound off. Every line can be followed from subtitles and captions alone.
- [ ] Subtitles have strong contrast and never cover the bar.
- [ ] Total length is 2:45 or less.
- [ ] Upload public or unlisted to YouTube or Vimeo, with the SRT file.
- [ ] Read every caption against the spec: no claims about speed compared with a keyboard, and no claim that Deaf users tested it.
