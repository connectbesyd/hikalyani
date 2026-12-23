import type { CSSProperties } from 'react'
import type { Design, Theme } from '../api'

export interface ThemeInfo {
  key: Theme
  label: string
  description: string
  /** Panel colours that read well with this theme. The first is the theme's own. */
  accents: { color: string; name: string }[]
  colors: {
    /** The page. */
    bg: string
    /** Warm bands: the reply section, footer, loader. */
    paper: string
    /** The reply card. */
    card: string
    ink: string
    muted: string
    line: string
  }
}

/** C9: the guest page's themes. One layout, different colours. Keys match the API (apps/api/src/events/design.ts). */
export const THEMES: ThemeInfo[] = [
  {
    key: 'kasavu',
    label: 'Kasavu',
    description: 'Ivory and gold, like a Kerala saree',
    accents: [
      { color: '#a67c1a', name: 'Gold' },
      { color: '#8c1c13', name: 'Kumkum red' },
      { color: '#2f6b4f', name: 'Leaf green' },
      { color: '#1f4e79', name: 'Peacock blue' },
    ],
    colors: { bg: '#fffdf8', paper: '#f6efdf', card: '#ffffff', ink: '#2b2118', muted: '#6b5d4f', line: '#e8dcc0' },
  },
  {
    key: 'temple',
    label: 'Temple',
    description: 'Deep maroon with gold',
    accents: [
      { color: '#e0b252', name: 'Gold' },
      { color: '#f2c6a0', name: 'Sandal' },
      { color: '#ffd27a', name: 'Marigold' },
      { color: '#efb0b8', name: 'Rose' },
    ],
    colors: { bg: '#2e0a0e', paper: '#3b0d12', card: '#4d151b', ink: '#fbefd9', muted: '#e0c9a6', line: '#6e2a2f' },
  },
  {
    key: 'classic',
    label: 'Classic',
    description: 'Clean white, simple and modern',
    accents: [
      { color: '#1f3a5f', name: 'Navy' },
      { color: '#8c1c13', name: 'Red' },
      { color: '#2f6b4f', name: 'Green' },
      { color: '#5b3a8c', name: 'Purple' },
    ],
    colors: { bg: '#ffffff', paper: '#f4f4f6', card: '#ffffff', ink: '#1c1c1e', muted: '#5c5c66', line: '#e3e3e8' },
  },
  {
    key: 'blush',
    label: 'Blush',
    description: 'Warm pink and rose clay',
    accents: [
      { color: '#b07a6a', name: 'Rose clay' },
      { color: '#7a4b4b', name: 'Rosewood' },
      { color: '#8a6a45', name: 'Tan' },
      { color: '#5f6b74', name: 'Slate' },
    ],
    colors: { bg: '#fcf6f3', paper: '#f6e9e4', card: '#ffffff', ink: '#3a2a2a', muted: '#8c7470', line: '#ecd9d3' },
  },
  {
    key: 'night',
    label: 'Night',
    description: 'Dark, with soft gold',
    accents: [
      { color: '#c9a86a', name: 'Soft gold' },
      { color: '#e0b252', name: 'Gold' },
      { color: '#9fc5b0', name: 'Mint' },
      { color: '#efb0b8', name: 'Rose' },
    ],
    colors: { bg: '#14161c', paper: '#1d2029', card: '#232733', ink: '#f1ece2', muted: '#b5ad9e', line: '#2e3240' },
  },
  {
    key: 'emerald',
    label: 'Emerald',
    description: 'Rich emerald green with antique gold',
    accents: [
      { color: '#d4a537', name: 'Antique gold' },
      { color: '#b39f84', name: 'Champagne' },
      { color: '#9fc5b0', name: 'Mint' },
      { color: '#efb0b8', name: 'Rose' },
    ],
    colors: { bg: '#022b25', paper: '#053a32', card: '#07483e', ink: '#f3ecdc', muted: '#b4cfc6', line: '#0d5a4d' },
  },
]

export const themeInfo = (key: string): ThemeInfo => THEMES.find((t) => t.key === key) ?? THEMES[0]

/** Relative luminance of #rrggbb (WCAG). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Text on an accent panel: light on dark accents, dark on light ones (gold, sandal, mint). */
export const onAccent = (accent: string) => (luminance(accent) > 0.3 ? '#241c14' : '#f4f1ea')

/** The CSS variables the guest page reads (.iv in index.css). */
export function themeStyle(design: Pick<Design, 'theme' | 'accentColor'>): CSSProperties {
  const t = themeInfo(design.theme)
  const accent = design.accentColor ?? t.accents[0].color
  return {
    '--iv-bg': t.colors.bg,
    '--iv-paper': t.colors.paper,
    '--iv-card': t.colors.card,
    '--iv-ink': t.colors.ink,
    '--iv-muted': t.colors.muted,
    '--iv-line': t.colors.line,
    '--iv-accent': accent,
    '--iv-on-accent': onAccent(accent),
  } as CSSProperties
}
