import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import boxes from '@/assets/posters/posters.json';

const frames: Record<string, { height: number; shift: number }> = boxes;

const renders = import.meta.glob<ImageMetadata>('../assets/renders/*.webp', { eager: true, import: 'default' });
const labels = import.meta.glob<string>('../assets/labels/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const models = import.meta.glob<string>('../assets/models/*.glb', { eager: true, query: '?url&no-inline', import: 'default' });
const posters = import.meta.glob<string>('../assets/posters/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

export type Flavor = CollectionEntry<'flavors'>['data'] & { id: string; render: ImageMetadata };

export async function getFlavors(): Promise<Flavor[]> {
  const entries = await getCollection('flavors');
  return entries
    .map(({ id, data }) => ({ ...data, id, render: renders[`../assets/renders/${id}.webp`]! }))
    .sort((a, b) => a.order - b.order);
}

export function toBottle({ id, name, shape, liquid, render }: Flavor) {
  return {
    id,
    name,
    shape,
    liquid,
    model: models[`../assets/models/${shape}.glb`]!,
    label: labels[`../assets/labels/${id}.webp`]!,
    neck: labels[`../assets/labels/${id}-neck.webp`]!,
    labelNormal: labels[`../assets/labels/${id}-normal.webp`]!,
    labelOrm: labels[`../assets/labels/${id}-orm.webp`]!,
    neckNormal: labels[`../assets/labels/${id}-neck-normal.webp`]!,
    neckOrm: labels[`../assets/labels/${id}-neck-orm.webp`]!,
    poster: posters[`../assets/posters/${id}.webp`] ?? render.src,
    posterHeight: frames[id]?.height ?? 7,
    posterShift: frames[id]?.shift ?? 0,
  };
}
