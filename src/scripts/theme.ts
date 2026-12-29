export type Theme = { bg: string; deep: string; glow: string; accent: string; ink: string };

export function applyTheme(theme: Theme) {
  const style = document.documentElement.style;
  for (const [key, value] of Object.entries(theme)) style.setProperty(`--${key}`, value);
  window.dispatchEvent(new CustomEvent<Theme>('theme', { detail: theme }));
}

export function pageTheme(): Theme | undefined {
  const raw = document.body.dataset.theme;
  return raw ? (JSON.parse(raw) as Theme) : undefined;
}
