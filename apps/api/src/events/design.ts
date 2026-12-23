/**
 * C9/C10: how the guest page looks. The themes' colours live in the web app;
 * the API only knows their keys, so a stored theme is always one the web app
 * can draw.
 */
/**
 * A template is a layout of the guest page; a theme is a colour palette within it.
 * Each template offers its own palettes (some, like 'ink', are shared).
 */
export const TEMPLATES = {
  editorial: ['kasavu', 'temple', 'classic', 'blush', 'night', 'emerald'],
  arch: ['blush', 'kasavu', 'temple', 'classic', 'night', 'emerald'],
  monogram: ['classic', 'kasavu', 'temple', 'blush', 'night', 'emerald'],
  card: ['emerald', 'kasavu', 'temple', 'classic', 'blush', 'night'],
  split: ['night', 'kasavu', 'temple', 'classic', 'blush', 'emerald'],
  poster: ['temple', 'kasavu', 'classic', 'blush', 'night', 'emerald'],
} as const;
export const TEMPLATE_KEYS = ['editorial', 'arch', 'monogram', 'card', 'split', 'poster'] as const;
export type Template = (typeof TEMPLATE_KEYS)[number];

export const THEMES = ['kasavu', 'temple', 'classic', 'blush', 'night', 'emerald'] as const;
export type Theme = (typeof THEMES)[number];

/** The palettes a template offers; the first is its own. */
export const themesOf = (template: Template): readonly Theme[] => TEMPLATES[template];


/** The design fields of an event, as the builder and the guest page see them. */
export interface DesignView {
  template: Template;
  theme: Theme;
  /** #rrggbb, or null for the theme's own. */
  accentColor: string | null;
  showCountdown: boolean;
  showGallery: boolean;
  showWishes: boolean;
  showStream: boolean;
}

export function designView(row: {
  template?: string;
  theme: string;
  accentColor: string | null;
  showCountdown: boolean;
  showGallery: boolean;
  showWishes: boolean;
  showStream: boolean;
}): DesignView {
  const template = (TEMPLATE_KEYS as readonly string[]).includes(row.template ?? '') ? (row.template as Template) : 'editorial';
  return {
    template,
    theme: (TEMPLATES[template] as readonly string[]).includes(row.theme) ? (row.theme as Theme) : TEMPLATES[template][0],
    accentColor: row.accentColor,
    showCountdown: row.showCountdown,
    showGallery: row.showGallery,
    showWishes: row.showWishes,
    showStream: row.showStream,
  };
}
