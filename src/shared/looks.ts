/**
 * The color themes. The first two are our own. The others are the color themes people install most
 * (vscodethemes.com, sorted by installs, December 2026, plus Solarized, which comes with VS Code), in their published colors.
 * lib/look.ts works out every other color from these few, so text stays readable in all of them.
 */
export interface Look {
  id: string
  name: string
  /** Cards. The window behind them is a little darker. */
  back: string
  text: string
  /** Yes, and the main button. */
  main: string
  /** The line that follows the hands. */
  second: string
}

export const LOOKS = [
  { id: 'light', name: 'SignOS Light', back: '#ffffff', text: '#15171c', main: '#1557e0', second: '#e8590c' },
  { id: 'dark', name: 'SignOS Dark', back: '#212328', text: '#f4f5f7', main: '#6ea0ff', second: '#ff8a3d' },
  { id: 'github-light', name: 'GitHub Light', back: '#ffffff', text: '#1f2328', main: '#1a7f37', second: '#218bff' },
  { id: 'github-dark', name: 'GitHub Dark', back: '#0d1117', text: '#f0f6fc', main: '#56d364', second: '#79c0ff' },
  { id: 'one-dark', name: 'One Dark', back: '#282c34', text: '#abb2bf', main: '#61afef', second: '#e06c75' },
  { id: 'one-light', name: 'One Light', back: '#fafafa', text: '#383a42', main: '#2f5af3', second: '#de3e35' },
  { id: 'dracula', name: 'Dracula', back: '#282a36', text: '#f8f8f2', main: '#bd93f9', second: '#ff79c6' },
  { id: 'ayu-light', name: 'Ayu Light', back: '#f8f9fa', text: '#5c6166', main: '#ffaa33', second: '#399ee6' },
  { id: 'monokai', name: 'Monokai', back: '#2d2a2e', text: '#fcfcfa', main: '#ffd866', second: '#ff6188' },
  { id: 'night-owl', name: 'Night Owl', back: '#011627', text: '#d6deeb', main: '#7fdbca', second: '#c792ea' },
  { id: 'tokyo-night', name: 'Tokyo Night', back: '#1a1b26', text: '#c0caf5', main: '#7aa2f7', second: '#f7768e' },
  { id: 'palenight', name: 'Palenight', back: '#292d3e', text: '#cccccc', main: '#ffcb6b', second: '#c792ea' },
  { id: 'synthwave', name: "SynthWave '84", back: '#262335', text: '#ffffff', main: '#fede5d', second: '#ff7edb' },
  { id: 'cobalt', name: 'Cobalt', back: '#193549', text: '#ffffff', main: '#ffc600', second: '#6ae3fa' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', back: '#eff1f5', text: '#4c4f69', main: '#1e66f5', second: '#ea76cb' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', back: '#1e1e2e', text: '#cdd6f4', main: '#f9e2af', second: '#f5c2e7' },
  { id: 'nord', name: 'Nord', back: '#2e3440', text: '#d8dee9', main: '#88c0d0', second: '#b48ead' },
  { id: 'gruvbox', name: 'Gruvbox', back: '#282828', text: '#ebdbb2', main: '#fabd2f', second: '#fb4934' },
  { id: 'solarized-light', name: 'Solarized Light', back: '#fdf6e3', text: '#657b83', main: '#b58900', second: '#2aa198' },
  { id: 'solarized-dark', name: 'Solarized Dark', back: '#002b36', text: '#839496', main: '#b58900', second: '#2aa198' }
] as const satisfies readonly Look[]

export type LookId = (typeof LOOKS)[number]['id']
export const LOOK_IDS = LOOKS.map((l) => l.id) as [LookId, ...LookId[]]
