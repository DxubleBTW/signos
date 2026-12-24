/** Every measured number on the site. They are the ones in the README. Change them here and nowhere else. All signers are generated avatars, not people. */

export const RESULTS = {
  date: 'December 23, 2026',
  /** 27 commands by two avatars each, kept out of development. `wrong` offered an action that was not meant. The rest offered nothing. */
  tries: 54,
  commands: 27,
  ways: [
    { id: 'words', name: 'Words only', right: 25, wrong: 8, says: 'SignOS only had the words that Sign-Speak read.' },
    { id: 'moves', name: 'Words and movement', right: 48, wrong: 4, says: 'It also compared the hands with the examples that come with SignOS.' },
    { id: 'taught', name: 'After one lesson', right: 49, wrong: 4, says: 'Each command was signed to SignOS once before.' }
  ],
  /** Sentences that ask for nothing. Right in all three ways. */
  ordinary: { alone: 16, of: 16 },
  /** Clips played through the finished app, to the live service. */
  live: {
    clips: 24,
    right: 16,
    commands: 19,
    alone: 5,
    ordinary: 5,
    wrong: [
      ['Open Netflix', 'Read “Open the door” and ran nothing'],
      ['Search for flights to New York', 'Offered a search for “the airport”'],
      ['Write an email to Maria about dinner', 'Offered an email to Mary']
    ]
  },
  /** A wrong reading from that live run that offered an action. */
  misread: { signed: 'Search for flights to New York', read: 'Search for the airport', query: 'the airport' },
  /** A wrong reading from that live run that the movement put right. */
  rescued: { signed: 'Show the desktop', read: 'Let me show you the table.' },
  /** Seconds. */
  reading: { median: 2.0, from: 1.4, to: 5.1, sentences: 15 },
  deciding: 0.006,
  avatar: { median: 2.5, questions: 6 },
  claude: { right: 10, of: 10, dollars: 0.0008 },
  hands: { from: 18.4, to: 19.6, clips: 19, falseThumbs: 0, longestAccident: 0.2, needed: 1 },
  screens: 51
} as const

export const percent = (right: number): number => Math.round((right / RESULTS.tries) * 100)
