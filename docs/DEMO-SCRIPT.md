# SignOS demo script

Length: 2 minutes 45 seconds at most. The hackathon limit is 3 minutes.

Pitch line: "Use your computer in your own language."

## Ground rules for this video

- The video must make sense with the sound off. Every spoken line is also burned in as a subtitle, and an SRT file with the same text is uploaded with the video.
- Narration is optional. If it is recorded, it says exactly the subtitle text and nothing more.
- No music. The only sound is the narrator, or silence.
- Every input clip in this video is a generated clip of Sign-Speak's signing avatar. Whenever one plays, the overlay shows the label "Synthetic test clip". The video says this openly in shot 3.
- Everything in the app is real output. Do not type words into the transcript to fake a recognition result. Do not speed up footage. If a wait is cut, show "Cut: N seconds removed" on screen for the length of the cut.
- Subtitles sit at the bottom of the frame and never cover the overlay, the words or the action card.

## Shots

"On-screen caption" is a title or label placed on the picture. "Subtitle" is what the narrator says, shown as a subtitle in every shot.

| # | Time | What is on screen | On-screen caption | Subtitle (narrator) |
|---|---|---|---|---|
| 1 | 0:00-0:07 | A Windows desktop. A keyboard and mouse on a desk, then the Windows Voice Access bar. | "Keyboard. Mouse. Voice." | "You can run a Windows PC with a keyboard, a mouse or your voice." |
| 2 | 0:07-0:14 | The same desktop. The SignOS overlay slides in at the side. | "SignOS. Use your computer in your own language." | "You cannot run it in sign language. SignOS lets you run Windows by signing in ASL." |
| 3 | 0:14-0:22 | Plain card, dark text on a light background. | "The signer in this video is Sign-Speak's avatar, not a person. No Deaf users have tested SignOS yet." | "The signer you will see is an avatar. No Deaf users have tested SignOS yet." |
| 4 | 0:22-0:38 | Overlay over an empty desktop. Clip S1 plays in the camera area. Words appear live: "open notepad". The action card shows "Open Notepad" and a 5-second countdown. The avatar signs the action back. Notepad opens. The overlay says the result. | "Synthetic test clip" on the clip. "Live recognition by Sign-Speak" under the words. | "Sign a command. Read the words. Check the action. After 5 seconds it runs." |
| 5 | 0:38-0:48 | Card with the loop as five numbered steps beside a still of the overlay. | "1 Sign. 2 Read the words. 3 Check the action. 4 Wait, or say Yes. 5 Done." | "Nothing runs until you have seen the words and the action." |
| 6 | 0:48-1:12 | Notepad is open. Clip S2 plays. The words come back wrong: [DATA NEEDED: the real misrecognized words from a recorded take]. The action card shows the wrong text and starts a countdown. The cursor clicks the words. The countdown stops and the card says it is paused. The words are corrected to "type see you at noon". A new action card shows the right text. The countdown ends and the text appears in Notepad. | "Synthetic test clip" on the clip. "Recognition made a mistake." then "Fixed before it ran." | "Recognition makes mistakes. Here it got a word wrong. Editing the words stops the countdown. SignOS works out the action again and shows it before it runs." |
| 7 | 1:12-1:40 | Clip S3 plays. Words: "close notepad". A confirm card: "Close Notepad?" with "Unsaved work may be lost." There is no countdown. The avatar signs the question. A clock in the corner shows 10 seconds passing. Nothing closes. Clip S4 plays. Words: "no". The card goes away. Notepad and its text are still there. | "Synthetic test clip" on each clip. "Waiting for Yes" on the card. | "Closing a window can lose work, so SignOS waits for Yes. It never runs this by itself. The avatar signs the question back. Here the answer is no, so nothing closes." |
| 8 | 1:40-1:52 | Clip S5 plays. Words: "don't close notepad". The overlay says it is not a command. Notepad stays open. | "Synthetic test clip" on the clip. "Not a command. Nothing ran." | "A sentence with don't or not never runs anything. Neither does signing that is not a command, such as talking to someone in the room." |
| 9 | 1:52-2:10 | One diagram, left to right: "Your camera" to "Sign-Speak real-time (WebRTC)" to "Words" to "SignOS rules, on your PC (Claude only if the rules do not know, and then it asks Yes)" to "Action". A second arrow from SignOS back to Sign-Speak, labelled "Text for the avatar", and from Sign-Speak to the overlay, labelled "Avatar video". A box above: "SignOS server: makes a one-session client secret. API keys stay here." | "How SignOS uses the Sign-Speak API" | "Your camera goes straight to Sign-Speak's real-time API. Sign-Speak returns the words. SignOS turns them into one action on your PC. Sign-Speak's avatar signs the action back. The API keys stay on our server. The app only gets a secret for one session." |
| 10 | 2:10-2:22 | The settings panel. Text size set to Largest. Auto-run set to 0. Hands-free on. "Send corrections" shown off. Then a sentence typed into the overlay instead of signed. | "Largest text. Always wait for Yes. Type instead of sign." | "You can make the text larger, make every action wait for Yes, or type a command instead. Corrections go to Sign-Speak only if you turn that on." |
| 11 | 2:22-2:35 | Plain card. | "The developer does not know ASL. SignOS has not been tested with Deaf signers. Recognition makes mistakes. Windows only." | "Honest limits. I do not know ASL. No Deaf signers have tested this. Recognition makes mistakes, so you always see the words first. It runs on Windows only." |
| 12 | 2:35-2:45 | End card with the SignOS icon. | "Install SignOS for Windows: [DATA NEEDED: release URL]. Access code: [DATA NEEDED: how judges and testers get one]. Deaf signers: tell us what fails at [DATA NEEDED: contact address]." "Use your computer in your own language." | "Install SignOS for Windows from the link on screen. If you sign ASL, try it and tell us what fails. Use your computer in your own language." |

Checks on timing: the problem is stated by 0:14. The core loop runs from 0:22 to 0:38. The wrong translation is fixed in shot 6, the risky action waits in shot 7, the avatar signs back in shots 4 and 7, and the Sign-Speak API is shown in shot 9.

If the real time from the end of signing to the action card is longer than shot 4 allows, keep the real wait in shot 4 and take the time from shots 5 and 10. [DATA NEEDED: measured time from the end of signing to the action shown, from `tools/latency`.]

## Clips to record

Synthetic input clips, generated with Sign-Speak's signing avatar. Each one plays only with the "Synthetic test clip" label showing.

| Clip | Signed sentence | Used in |
|---|---|---|
| S1 | "open notepad" | Shot 4 |
| S2 | "type see you at noon" | Shot 6 |
| S3 | "close notepad" | Shot 7 |
| S4 | "no" | Shot 7 |
| S5 | "don't close notepad" | Shot 8 |

S2 must produce a real mistake. Play it through SignOS until a take comes back with a wrong word, and record that take. If no take is ever wrong, do not fake one. Use a different sentence that does come back wrong, and change the subtitle in shot 6 to match. [DATA NEEDED: which sentence and take gave a real mistake.]

Screen recordings, at 1920 by 1080, of the real app:

| Recording | Content | Used in |
|---|---|---|
| R1 | Desktop, keyboard, mouse, Windows Voice Access bar | Shot 1 |
| R2 | Overlay sliding in over the desktop | Shot 2 |
| R3 | S1 through the full loop, Notepad opening, avatar signing back | Shot 4 |
| R4 | S2, wrong words, edit, countdown paused, corrected text typed into Notepad | Shot 6 |
| R5 | S3, confirm card, avatar signing the question, 10-second wait, S4, card dropped | Shot 7 |
| R6 | S5, "not a command" message | Shot 8 |
| R7 | Settings panel changes, then a typed command | Shot 10 |

Still images and cards:

| Item | Content | Used in |
|---|---|---|
| C1 | Avatar and testing card | Shot 3 |
| C2 | Five-step loop card with a still of the overlay | Shot 5 |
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
- [ ] Subtitles have strong contrast and never cover the overlay.
- [ ] Total length is 2:45 or less.
- [ ] Upload public or unlisted to YouTube or Vimeo, with the SRT file.
- [ ] Read every caption against the spec: no claims about speed compared with a keyboard, and no claim that Deaf users tested it.
