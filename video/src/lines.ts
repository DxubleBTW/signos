/** The whole script. Change a line here and the scene, its caption and the subtitle file change with it. */

export interface Line {
  say: string
  /** The scene lasts at least this many seconds, for something to watch without words. */
  least?: number
  /** Quiet seconds after the last word. */
  rest?: number
}

export const LINES: readonly Line[] = [
  { say: 'You can type on your PC, click on it, even talk to it! But sign to it? Nope.', rest: 0.9 },
  { say: 'And people want to! In a 2024 study, 22 of 23 deaf people said they would want to use ASL with a home assistant.', rest: 0.9 },
  { say: 'So meet SignOS! Now you can use your computer in your own language.', rest: 0.7 },
  { say: 'Just sign a command to your webcam. Sign-Speak’s IRIS 5 turns it into words while you’re still signing!', rest: 0.5 },
  { say: 'SignOS turns those words into one action and checks with you first. Hold your thumb up, and poof, it closes!', rest: 1 },
  { say: 'Little things, like opening an app, just go after five seconds. Anything that could lose your work waits for your yes. And if you sign “don’t close Notepad”, it stays put!', rest: 0.9 },
  { say: 'But here’s the fun part: SignOS also follows how your hands move! It knows the movement for “show the desktop”, so down go the windows!', rest: 1 },
  { say: 'I threw 54 test commands at it. Following the hands took it from 25 right to 48! And you can teach it your way of signing. Just show it once!', rest: 1.9 },
  { say: 'And here’s the real app, reading a test clip live!', least: 10.8 },
  { say: 'Your camera goes straight to Sign-Speak. Your movements stay on your PC. And SignOS only picks from its own list of actions, so you stay in charge!', rest: 0.8 },
  { say: 'Try it on Windows 11! SignOS. Use your computer in your own language!', rest: 3.4 }
]
