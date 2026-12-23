import { defineTheme } from '@astryxdesign/core/theme'

/**
 * SignOS jelly on Astryx. Each pair is [peach, plum]: the app's light theme and its plum theme (src/renderer/common/base.css).
 * Jelly is always light with dark plum text on it, so buttons look the same on every ground.
 */
const ink = '#4f1a38'
const both = (v: string): [string, string] => [v, v]
const wet = 'inset 0 10px 12px -6px rgb(255 255 255 / 0.8), inset 0 -10px 14px -4px rgb(74 12 44 / 0.24), 0 8px 18px -8px rgb(36 2 20 / 0.55)'

export const signosTheme = defineTheme({
  name: 'signos',
  typography: {
    body: { family: 'Atkinson Hyperlegible Next Variable', fallbacks: "'Segoe UI', system-ui, sans-serif" },
    heading: { family: 'DynaPuff Variable', fallbacks: "'Segoe UI', system-ui, sans-serif" }
  },
  motion: { tempo: 1.1, character: 'expressive' },
  tokens: {
    '--color-accent': ['#a81049', '#ffe6ab'],
    '--color-on-accent': ['#fff6ea', ink],
    '--color-text-primary': ['#4a0c2c', '#fff6ea'],
    '--color-text-secondary': ['#7a3350', '#ffe0dc'],
    '--color-text-accent': ['#a81049', '#ffe6ab'],
    '--color-text-error': ['#a80f1e', '#ffdccb'],
    '--color-text-warning': ['#7a3350', '#ffe6ab'],
    '--color-icon-primary': ['#4a0c2c', '#fff6ea'],
    '--color-icon-secondary': ['#7a3350', '#ffe0dc'],
    '--color-icon-accent': ['#a81049', '#ffe6ab'],
    '--color-background-body': ['#ffe3cf', '#834262'],
    '--color-background-surface': ['rgb(255 255 255 / 0.6)', 'rgb(43 4 26 / 0.34)'],
    '--color-background-card': ['rgb(255 255 255 / 0.42)', 'rgb(43 4 26 / 0.2)'],
    '--color-background-muted': ['rgb(255 255 255 / 0.42)', 'rgb(43 4 26 / 0.2)'],
    '--color-background-popover': ['#fff4e2', '#5c2743'],
    '--color-neutral': ['rgb(142 27 70 / 0.12)', 'rgb(43 4 26 / 0.26)'],
    '--color-overlay-hover': both('transparent'),
    '--color-overlay-pressed': both('transparent'),
    '--color-border': ['rgb(142 27 70 / 0.28)', 'rgb(255 224 220 / 0.3)'],
    '--color-border-emphasized': ['#a85a72', '#f3bcc4'],
    '--color-border-control': ['#a85a72', '#f3bcc4'],
    '--color-track': ['#a85a72', '#f3bcc4'],
    '--focus-outline-width': '3px',
    '--focus-outline-offset': '3px',
    '--focus-outline-color': 'var(--color-text-primary)',
    '--size-element-sm': '44px',
    '--size-element-md': '48px',
    '--size-element-lg': '60px',
    '--radius-inner': '9px',
    '--radius-element': '18px',
    '--radius-container': '26px',
    '--radius-page': '40px',
    '--text-body-size': '1.125rem',
    '--text-body-leading': '1.5',
    '--text-large-size': 'clamp(1.25rem, 0.95rem + 0.9vw, 1.625rem)',
    '--text-large-weight': '400',
    '--text-large-leading': '1.45',
    '--text-label-size': '1.125rem',
    '--text-label-weight': '700',
    '--text-supporting-size': '1rem',
    '--text-supporting-leading': '1.5',
    '--text-heading-1-size': 'clamp(3.1rem, 0.6rem + 8.1vw, 9rem)',
    '--text-heading-1-weight': '700',
    '--text-heading-1-leading': '0.98',
    '--text-heading-2-size': 'clamp(2.5rem, 1.2rem + 4.6vw, 6rem)',
    '--text-heading-2-weight': '700',
    '--text-heading-2-leading': '1.02',
    '--text-heading-3-size': 'clamp(1.5rem, 1.1rem + 1.3vw, 2.25rem)',
    '--text-heading-3-weight': '700',
    '--text-heading-3-leading': '1.12'
  },
  components: {
    button: {
      base: {
        borderRadius: '24px 20px 26px 18px',
        fontFamily: "'DynaPuff Variable', 'Segoe UI', sans-serif",
        fontWeight: '600',
        fontSize: '1.125rem',
        paddingInline: '1.375rem',
        color: ink,
        backgroundImage: 'linear-gradient(#fffdf8, #ffe6cd)',
        boxShadow: wet
      },
      'variant:primary': { backgroundImage: 'linear-gradient(#fff1b8, #ffc988)', color: ink },
      'variant:ghost': { backgroundImage: 'none', boxShadow: 'none', color: 'var(--color-text-primary)' },
      'size:lg': { fontSize: '1.375rem', paddingInline: '1.875rem', borderRadius: '34px 28px 36px 26px' }
    },
    'text-input': {
      base: { borderRadius: '20px 16px 22px 15px', borderWidth: '2px', fontSize: '1.125rem' }
    },
    'segmented-control': { base: { borderRadius: '30px 26px 32px 24px', padding: '5px' } },
    'segmented-control-item': {
      base: { fontFamily: "'DynaPuff Variable', 'Segoe UI', sans-serif", fontSize: '1.0625rem', borderRadius: '24px 20px 26px 18px' },
      selected: { backgroundImage: 'linear-gradient(#fff1b8, #ffc988)', color: ink, boxShadow: wet }
    },
    'kbd-key': {
      base: { backgroundImage: 'linear-gradient(#fffdf8, #ffe6cd)', color: ink, boxShadow: wet, borderRadius: '14px 11px 15px 10px', fontFamily: "'DynaPuff Variable', sans-serif", fontSize: '1.125rem', padding: '0.5rem 0.875rem' }
    }
  }
})
