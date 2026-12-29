import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, fontProviders } from 'astro/config';

const local = (name: string, cssVariable: string, file: string, weights: (400 | 500 | 600 | 700 | 900)[]) => ({
  provider: fontProviders.local(),
  name,
  cssVariable,
  fallbacks: ['sans-serif'],
  options: {
    variants: weights.map((weight) => ({
      weight,
      style: 'normal' as const,
      src: [`./src/assets/fonts/${file}-${weight}.woff2`] as [string],
    })) as [{ weight: number; style: 'normal'; src: [string] }],
  },
});

export default defineConfig({
  site: 'https://jackdaniels-web.vercel.app',
  devToolbar: { enabled: false },
  integrations: [react()],
  fonts: [
    local('Big Shoulders Display', '--font-big', 'display', [700, 900]),
    local('Instrument Sans', '--font-instrument', 'sans', [400, 500, 600]),
  ],
  vite: { plugins: [tailwindcss()] },
});
