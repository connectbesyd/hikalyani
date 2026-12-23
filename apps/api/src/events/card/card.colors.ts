/**
 * The guest page's palettes, as the printed card needs them. Copied from
 * apps/web/src/events/themes.ts (keep the two in step when a palette is added).
 */
export interface CardColors {
  /** The palette's own accent; a host-chosen accent colour replaces it. */
  accent: string;
  bg: string;
  paper: string;
  ink: string;
  muted: string;
  line: string;
}

export const CARD_COLORS: Record<string, CardColors> = {
  kasavu: { accent: '#a67c1a', bg: '#fffdf8', paper: '#f6efdf', ink: '#2b2118', muted: '#6b5d4f', line: '#e8dcc0' },
  temple: { accent: '#e0b252', bg: '#2e0a0e', paper: '#3b0d12', ink: '#fbefd9', muted: '#e0c9a6', line: '#6e2a2f' },
  classic: { accent: '#1f3a5f', bg: '#ffffff', paper: '#f4f4f6', ink: '#1c1c1e', muted: '#5c5c66', line: '#e3e3e8' },
  night: { accent: '#c9a86a', bg: '#14161c', paper: '#1d2029', ink: '#f1ece2', muted: '#b5ad9e', line: '#2e3240' },
  blush: { accent: '#b07a6a', bg: '#fcf6f3', paper: '#f6e9e4', ink: '#3a2a2a', muted: '#8c7470', line: '#ecd9d3' },
  emerald: { accent: '#d4a537', bg: '#022b25', paper: '#053a32', ink: '#f3ecdc', muted: '#b4cfc6', line: '#0d5a4d' },
};

export function cardColors(theme: string, accentColor: string | null): CardColors {
  const base = CARD_COLORS[theme] ?? CARD_COLORS.kasavu;
  return accentColor ? { ...base, accent: accentColor } : base;
}
