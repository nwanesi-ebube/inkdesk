import type { ThemePreset } from '../../types/inkdesk';

export interface ThemePalette {
  desk: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  accent: string;
  danger: string;
  highlight: string;
  isDark: boolean;
}

export const THEME_PRESETS: Record<Exclude<ThemePreset, 'system'>, ThemePalette> = {
  light: {
    desk: '#E8ECF2',
    surface: '#FFFFFF',
    surfaceMuted: '#F3F5F9',
    text: '#17233F',
    textMuted: '#52607A',
    border: '#D5DCE6',
    accent: '#2253C8',
    danger: '#C22F2F',
    highlight: '#FFE14D',
    isDark: false,
  },
  dark: {
    desk: '#121826',
    surface: '#1C2436',
    surfaceMuted: '#242E44',
    text: '#E8EDF7',
    textMuted: '#A1B0C9',
    border: '#2E3A54',
    accent: '#8AABFF',
    danger: '#FF8A80',
    highlight: '#FFE14D',
    isDark: true,
  },
  blue: {
    desk: '#DCE6F7',
    surface: '#FFFFFF',
    surfaceMuted: '#EDF3FC',
    text: '#142342',
    textMuted: '#4A5D82',
    border: '#C4D4EE',
    accent: '#1D4ED8',
    danger: '#C22F2F',
    highlight: '#FFE14D',
    isDark: false,
  },
  purple: {
    desk: '#EAE6F7',
    surface: '#FFFFFF',
    surfaceMuted: '#F3F0FA',
    text: '#231942',
    textMuted: '#5E537D',
    border: '#D6CEEC',
    accent: '#6D28D9',
    danger: '#C22F2F',
    highlight: '#FFE14D',
    isDark: false,
  },
  neutral: {
    desk: '#E8E8E4',
    surface: '#FFFFFF',
    surfaceMuted: '#F4F4F1',
    text: '#1F2421',
    textMuted: '#5B615E',
    border: '#D6D6D0',
    accent: '#334155',
    danger: '#C22F2F',
    highlight: '#FFE14D',
    isDark: false,
  },
};

export function resolveThemePalette(
  preset: ThemePreset,
  customAccent?: string,
  systemPrefersDark = false,
): ThemePalette {
  const effectiveKey: Exclude<ThemePreset, 'system'> =
    preset === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preset;
  const base = THEME_PRESETS[effectiveKey];
  return {
    ...base,
    accent: customAccent && customAccent.trim() ? customAccent : base.accent,
  };
}

function isLightHexColour(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean) && !/^[0-9a-fA-F]{3}$/.test(clean)) {
    return false;
  }
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.56;
}

export function applyThemeToDocument(
  preset: ThemePreset,
  customAccent?: string,
): () => void {
  const apply = () => {
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const palette = resolveThemePalette(preset, customAccent, prefersDark);
    const root = document.documentElement;

    root.style.setProperty('--ink-desk', palette.desk);
    root.style.setProperty('--ink-surface', palette.surface);
    root.style.setProperty('--ink-surface-muted', palette.surfaceMuted);
    root.style.setProperty('--ink-text', palette.text);
    root.style.setProperty('--ink-text-muted', palette.textMuted);
    root.style.setProperty('--ink-border', palette.border);
    root.style.setProperty('--ink-accent', palette.accent);
    root.style.setProperty('--ink-danger', palette.danger);
    root.style.setProperty('--ink-highlight', palette.highlight);

    if (palette.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    root.classList.toggle('ink-accent-light', isLightHexColour(palette.accent));
    root.classList.toggle('ink-danger-light', isLightHexColour(palette.danger));
  };

  apply();

  if (preset === 'system' && typeof window !== 'undefined' && window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }
  return () => {};
}

export function applyInterfaceFontSize(sizePx?: number): void {
  if (typeof document === 'undefined') return;
  const safe = Math.max(14, Math.min(18, Math.round(sizePx ?? 14)));
  document.documentElement.style.fontSize = `${safe}px`;
}

