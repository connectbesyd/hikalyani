import type { Template } from '../api'
import { THEMES, type ThemeInfo } from './themes'

export interface TemplateInfo {
  key: Template
  label: string
  description: string
  /** The colour palettes this template offers; the first is its own. Keys match the API (apps/api/src/events/design.ts). */
  palettes: ThemeInfo['key'][]
  /** What the host should know about the photos it uses. */
  photos: string
}

/** The guest page's layouts. */
export const TEMPLATES: TemplateInfo[] = [
  {
    key: 'editorial',
    label: 'Editorial',
    description: 'A full-photo opening, then a colour panel for each function',
    palettes: ['kasavu', 'temple', 'classic', 'blush', 'night', 'emerald'],
    photos: 'Uses your main photo, and the gallery as a carousel.',
  },
  {
    key: 'arch',
    label: 'Arch',
    description: 'Airy and minimal: every function is an arched photo',
    palettes: ['blush', 'kasavu', 'temple', 'classic', 'night', 'emerald'],
    photos: 'Uses your main photo and gallery photos, one arch for each function.',
  },
  {
    key: 'monogram',
    label: 'Monogram',
    description: 'Cinematic: initials over the photo, a countdown band, a timeline',
    palettes: ['classic', 'kasavu', 'temple', 'blush', 'night', 'emerald'],
    photos: 'Looks best with three photos: the main photo and two from the gallery.',
  },
  {
    key: 'card',
    label: 'Card',
    description: 'A classic printed invitation: one centred card with an oval photo',
    palettes: ['emerald', 'kasavu', 'temple', 'classic', 'blush', 'night'],
    photos: 'Uses your main photo in an oval frame.',
  },
  {
    key: 'split',
    label: 'Split',
    description: 'A tall photo beside the names and a row for each function',
    palettes: ['night', 'kasavu', 'temple', 'classic', 'blush', 'emerald'],
    photos: 'Uses your main photo, shown tall.',
  },
  {
    key: 'poster',
    label: 'Poster',
    description: 'Bold: huge names, a wide photo, large numbered blocks',
    palettes: ['temple', 'kasavu', 'classic', 'blush', 'night', 'emerald'],
    photos: 'Uses your main photo as a wide strip.',
  },
]

export const templateInfo = (key: string): TemplateInfo => TEMPLATES.find((t) => t.key === key) ?? TEMPLATES[0]

/** The palettes of a template, with their colours. */
export const palettesOf = (key: string): ThemeInfo[] =>
  templateInfo(key)
    .palettes.map((p) => THEMES.find((t) => t.key === p))
    .filter((t): t is ThemeInfo => !!t)
