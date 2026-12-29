import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const level = z.number().int().min(1).max(5);

const flavors = defineCollection({
  loader: file('src/content/flavors.json'),
  schema: z.object({
    order: z.number(),
    name: z.string(),
    word: z.string(),
    kind: z.string(),
    shape: z.enum(['square', 'gentleman', 'barrel']),
    abv: z.number(),
    tagline: z.string(),
    story: z.string(),
    notes: z.array(z.string()),
    serve: z.string(),
    sweet: level,
    spice: level,
    oak: level,
    theme: z.object({ bg: hex, deep: hex, glow: hex, accent: hex, ink: hex }),
    label: z.object({ paper: hex, ink: hex }),
    liquid: hex,
  }),
});

export const collections = { flavors };
