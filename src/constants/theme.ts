import { Platform } from 'react-native';

/**
 * MSGI One Institutional Design Tokens & Theme
 * Primary brand: #781C4C (Institutional Dark Burgundy)
 * Primary dark: #561236
 * Primary soft tint: #F7EDF2
 */
export const BrandColors = {
  primary: '#781C4C',
  primaryDark: '#561236',
  primarySoft: '#F7EDF2',
  primaryLight: '#9E2A67',
  accent: '#A62664',
} as const;

export const SemanticColors = {
  verified: '#15803D', // Success / Verified Green
  success: '#15803D',
  pending: '#B45309', // Warning / Pending Amber
  warning: '#B45309',
  error: '#B91C1C', // Error / Rejected Red
  rejected: '#B91C1C',
  info: '#1D4ED8',
} as const;

export const Colors = {
  light: {
    // Brand
    tint: BrandColors.primary,
    primary: BrandColors.primary,
    primaryDark: BrandColors.primaryDark,
    primarySoft: BrandColors.primarySoft,

    // Surfaces
    background: '#F8F9FA',
    backgroundElement: '#FFFFFF',
    backgroundSelected: BrandColors.primarySoft,
    card: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceSubtle: '#F3F4F6',

    // Text
    text: '#1F2937',
    textSecondary: '#6B7280',
    textMuted: '#9CA3AF',
    textInverse: '#FFFFFF',

    // Borders & Dividers
    border: '#E5E7EB',
    borderFocus: BrandColors.primary,

    // Semantics
    ...SemanticColors,
  },
  dark: {
    // Brand
    tint: '#D977A6',
    primary: '#D977A6',
    primaryDark: '#561236',
    primarySoft: '#2D1522',

    // Surfaces
    background: '#111827',
    backgroundElement: '#1F2937',
    backgroundSelected: '#374151',
    card: '#1F2937',
    surface: '#1F2937',
    surfaceSubtle: '#111827',

    // Text
    text: '#F9FAFB',
    textSecondary: '#9CA3AF',
    textMuted: '#6B7280',
    textInverse: '#111827',

    // Borders & Dividers
    border: '#374151',
    borderFocus: '#D977A6',

    // Semantics
    ...SemanticColors,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
    serif: 'var(--font-serif, Georgia, serif)',
    rounded: 'var(--font-rounded, sans-serif)',
    mono: 'var(--font-mono, monospace)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BorderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 70 }) ?? 0;
export const MaxContentWidth = 800;
