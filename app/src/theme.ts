/**
 * Design tokens extracted from docs/design/nafas-ui.html (component sheet + all screens).
 * Change values here, never inline in screens.
 */
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from '@expo-google-fonts/ibm-plex-sans';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';

import type { Decision } from '@/api/types';

// ─── Colours ────────────────────────────────────────────────────────────────
export const colors = {
  ink: '#14211F', // main text
  ink2: '#4A5A57', // secondary text, labels
  muted: '#9AA8A5', // empty radio ring
  teal: '#0E6B66', // brand, primary button, active tab
  tealDark: '#0A4F4B', // link hover, text on teal tint
  tealTint: '#DDEFEC', // icon tiles, info notes
  surface: '#F3F6F5', // screen background
  card: '#FFFFFF',
  line: '#D5DEDB', // borders, dividers
  segment: '#E3E9E7', // segmented control track
  handle: '#C7D1CE', // bottom-sheet handle
  dashed: '#A9B6B3', // dashed "Nothing / Not sure" options
  white: '#FFFFFF',
  backdrop: 'rgba(12,24,22,0.5)', // behind bottom sheets

  simulatedBg: '#E7E6F7',
  simulatedFg: '#3A3486',

  // Amber note on the profile screen
  noteAmberBg: '#FFF0D4',
  noteAmberFg: '#5C3800',

  // Serious alert full screen
  alertBg: '#B3261E',
  onAlertOverlay: 'rgba(0,0,0,0.2)',
  onAlertChip: 'rgba(0,0,0,0.18)',
  onAlertBadge: 'rgba(255,255,255,0.2)',
  sosRingInner: '#F8D3D0',
} as const;

/** One palette per decision. Colour is never the only signal: always pair with the word and icon. */
export type DecisionPalette = {
  bg: string; // decision card / icon circle
  fg: string; // text and icons on bg
  iconBg: string; // circle behind the icon on the card
  divider: string; // lines and the confidence track on the card
  bar: string; // confidence bar fill
  tint: string; // pill / soft background
  text: string; // text on tint, status text in chips
  accent: string; // chip border and status dot
};

export const decisionColors: Record<Decision, DecisionPalette> = {
  Stay: {
    bg: '#1D7A4C',
    fg: '#FFFFFF',
    iconBg: 'rgba(255,255,255,0.18)',
    divider: 'rgba(255,255,255,0.28)',
    bar: '#FFFFFF',
    tint: '#E2F2E9',
    text: '#145C38',
    accent: '#1D7A4C',
  },
  Careful: {
    bg: '#F2AA3C',
    fg: '#2A1A00',
    iconBg: 'rgba(255,255,255,0.4)',
    divider: 'rgba(42,26,0,0.16)',
    bar: '#2A1A00',
    tint: '#FFF0D4',
    text: '#7A4A00',
    accent: '#B26B00',
  },
  Leave: {
    bg: '#C42B23',
    fg: '#FFFFFF',
    iconBg: 'rgba(255,255,255,0.18)',
    divider: 'rgba(255,255,255,0.28)',
    bar: '#FFFFFF',
    tint: '#FCE6E4',
    text: '#A0211B',
    accent: '#C42B23',
  },
};

// ─── Fonts ──────────────────────────────────────────────────────────────────
// IBM Plex Sans for English, IBM Plex Sans Arabic for Arabic (it also covers Latin,
// so numbers and "PM2.5" look right inside Arabic text).
export const fontAssets = {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
};

export type FontWeight = 'regular' | 'medium' | 'semibold' | 'bold';

const fontNames: Record<'latin' | 'arabic', Record<FontWeight, keyof typeof fontAssets>> = {
  latin: {
    regular: 'IBMPlexSans_400Regular',
    medium: 'IBMPlexSans_500Medium',
    semibold: 'IBMPlexSans_600SemiBold',
    bold: 'IBMPlexSans_700Bold',
  },
  arabic: {
    regular: 'IBMPlexSansArabic_400Regular',
    medium: 'IBMPlexSansArabic_500Medium',
    semibold: 'IBMPlexSansArabic_600SemiBold',
    bold: 'IBMPlexSansArabic_700Bold',
  },
};

/** Custom fonts on Android ignore fontWeight, so each weight is its own family. */
export function fontFamily(language: string, weight: FontWeight): string {
  return fontNames[language === 'ar' ? 'arabic' : 'latin'][weight];
}

// ─── Type scale ─────────────────────────────────────────────────────────────
type TypeStyle = { size: number; lineHeight: number; weight: FontWeight; letterSpacing?: number };

export const typography = {
  decision: { size: 76, lineHeight: 76, weight: 'bold', letterSpacing: -1.5 }, // Home card word
  decisionCompact: { size: 56, lineHeight: 56, weight: 'bold', letterSpacing: -1.5 }, // component sheet card
  alertTitle: { size: 54, lineHeight: 57, weight: 'bold', letterSpacing: -1 }, // "Leave now"
  hero: { size: 38, lineHeight: 44, weight: 'bold', letterSpacing: -0.5 }, // Welcome headline
  title: { size: 30, lineHeight: 36, weight: 'bold' }, // onboarding step titles
  eventDecision: { size: 34, lineHeight: 36, weight: 'bold' }, // decision word on Event detail
  screenTitle: { size: 26, lineHeight: 32, weight: 'bold' },
  sheetTitle: { size: 25, lineHeight: 30, weight: 'bold' }, // "What do you see or smell?"
  lead: { size: 17, lineHeight: 25, weight: 'regular' }, // intro paragraphs
  value: { size: 22, lineHeight: 28, weight: 'bold' }, // reading chip number
  cardType: { size: 19, lineHeight: 25, weight: 'semibold' }, // "Smoke or mist" on the card
  reason: { size: 18, lineHeight: 24, weight: 'semibold' },
  button: { size: 17, lineHeight: 22, weight: 'semibold' },
  body: { size: 16, lineHeight: 22, weight: 'regular' }, // body and advice
  bodyStrong: { size: 16, lineHeight: 22, weight: 'bold' },
  section: { size: 15, lineHeight: 20, weight: 'semibold' }, // "Right now", list titles
  small: { size: 14, lineHeight: 19, weight: 'medium' },
  label: { size: 13, lineHeight: 17, weight: 'medium' }, // field and card labels
  caption: { size: 12, lineHeight: 16, weight: 'semibold' }, // chip status, tab labels
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof typography;

// ─── Spacing (the gaps and paddings the design uses) ─────────────────────────
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 6,
  md: 8,
  ml: 10,
  lg: 12,
  xl: 14,
  xxl: 16,
  x3l: 18,
  x4l: 20,
  x5l: 24,
  screenX: 20, // horizontal screen padding
  screenTop: 56, // below the status bar
} as const;

// ─── Radius ─────────────────────────────────────────────────────────────────
export const radius = {
  bar: 3, // confidence bar, sheet handle
  swatch: 10,
  small: 12, // icon tile in "What to do", segmented item
  iconButton: 14, // header buttons
  field: 16, // inputs, day strip, notes
  chip: 18, // reading chip, buttons, pollution tile
  large: 20, // sheet options, big buttons
  info: 22, // "Why / What to do" card
  xl: 24, // "I'm OK" on the alert
  decision: 28, // decision card
  sheet: 30, // bottom sheet top corners
  pill: 999,
} as const;

// ─── Shadows (React Native boxShadow syntax, same values as the design CSS) ───
export const shadows = {
  segmentSelected: '0 1px 3px rgba(20,33,31,0.12)', // selected tab in segmented control
  knob: '0 1px 2px rgba(0,0,0,0.2)', // switch knob
  sosRings: `0 0 0 16px ${colors.sosRingInner}, 0 0 0 32px ${decisionColors.Leave.tint}`,
} as const;

// ─── Sizes ──────────────────────────────────────────────────────────────────
export const sizes = {
  touch: 44, // minimum touch target
  buttonMd: 52,
  buttonLg: 64,
  buttonXl: 76,
  tabBar: 88,
  pollutionTile: 60,
} as const;
