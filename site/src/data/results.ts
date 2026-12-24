/** Every measured number on the site. They are the ones in the README. Change them here and nowhere else. */

export const RESULTS = {
  date: 'December 23, 2026',
  /** The same clips, played to the live service this many times. `right` counts the correct readings. */
  runs: 2,
  clips: [
    { says: 'Open Notepad', right: 2 },
    { says: 'Turn the volume up', right: 2 },
    { says: 'Close Notepad', right: 2 },
    { says: 'My sister is visiting next week', right: 2 },
    { says: 'Search for the weather in Boston', right: 1 },
    { says: 'Don’t close Notepad', right: 1 },
    { says: 'Open the calculator', right: 0 },
    { says: 'Type see you at noon', right: 0 },
    { says: 'Close the window', right: 0 },
    { says: 'Write thank you for your help', right: 0 }
  ],
  /** The one wrong reading that offered an action. */
  misread: { signed: 'Search for the weather in Boston', read: 'Look for snow in Boston', query: 'snow in Boston' },
  /** Seconds. */
  reading: { median: 2.0, from: 1.4, to: 5.1, sentences: 15 },
  deciding: 0.006,
  avatar: { median: 2.5, questions: 6 },
  claude: { right: 10, of: 10, dollars: 0.0008 },
  hands: { from: 18.4, to: 19.6, clips: 19, falseThumbs: 0, longestAccident: 0.2, needed: 1 },
  screens: 47
} as const

export const READINGS = RESULTS.clips.length * RESULTS.runs
export const RIGHT = RESULTS.clips.reduce((n, c) => n + c.right, 0)
