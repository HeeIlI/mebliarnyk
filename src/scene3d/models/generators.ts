import { BoxGeometry, CylinderGeometry, SphereGeometry, LatheGeometry, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getParametricGenerator, type Furniture } from '@/domain';
import type { Generator, Part } from './parts';
import { comfort } from './comfort';
import { storage } from './storage';
import { dining } from './dining';
import { appliances } from './appliances';
import { decor } from './decor';
import { lamps } from './lamps';

const generators = new Map<string, Generator>();
function register(ids: string, generate: Generator) {
  for (const id of ids.split(' ')) generators.set(id, generate);
}
register('sofa sofa-corner armchair pouf bed bunk-bed kids-bed crib', comfort);
register(
  'nightstand dresser wardrobe wardrobe-sliding shelf bookcase tv-stand sideboard kitchen-base kitchen-wall kitchen-tall kitchen-island',
  storage,
);
register('desk office-chair dining-table coffee-table chair bar-stool table', dining);
register(
  'fridge stove oven dishwasher washer sink-vanity toilet bathtub shower radiator',
  appliances,
);
register('rug curtain mirror wall-art plant', decor);
register(
  'lamp-floor lamp-table lamp-pendant lamp-chandelier lamp-spot lamp-track lamp-wall',
  lamps,
);

const cache = new Map<string, Part[]>();
export function partsFor({
  categoryId: id,
  widthMm: w,
  heightMm: h,
  depthMm: d,
  params,
}: Furniture) {
  const spec = getParametricGenerator(id);
  const values =
    spec?.paramsSchema.safeParse(params ?? {}).data ?? spec?.paramsSchema.parse({}) ?? {};
  const key = JSON.stringify([id, w, h, d, values]);
  const existing = cache.get(key);
  if (existing) return existing;
  const parts: Part[] = [];
  const generate = generators.get(id);
  if (generate)
    generate(id, values, w, h, d, (slot, x, y, z, width, height, depth, shape = 0, finish) => {
      parts.push({
        slot,
        center: [x, y + height / 2, z],
        size: [width, height, depth],
        shape,
        finish,
      });
    });
  else
    parts.push({
      slot: 'body',
      center: [0, h / 2, 0],
      size: [w, h, d],
      shape: Number('edge' in values ? values.edge : 0),
    });
  if (cache.size >= 512) cache.delete(cache.keys().next().value ?? '');
  cache.set(key, parts);
  return parts;
}
export function shapeKey({ shape, size }: Part) {
  return typeof shape === 'number' && shape ? [shape, ...size].join(':') : String(shape);
}
export function geometryFor({ shape, size: [w, h, d] }: Part) {
  switch (shape) {
    case 'round':
      return new CylinderGeometry(0.5, 0.5, 1, 24);
    case 'foot':
      return new LatheGeometry(
        [
          new Vector2(0, -0.5),
          new Vector2(0.3, -0.5),
          new Vector2(0.5, 0.32),
          new Vector2(0.45, 0.5),
          new Vector2(0, 0.5),
        ],
        12,
      );
    case 'ball':
      return new SphereGeometry(0.5, 16, 8);
    case 'leaf':
      return new SphereGeometry(0.5, 8, 4);
    case 'dome':
      return new SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2)
        .scale(1, 2, 1)
        .translate(0, -0.5, 0);
    case 0:
      return new BoxGeometry();
    default:
      return new RoundedBoxGeometry(w, h, d, 1, shape).scale(1 / w, 1 / h, 1 / d);
  }
}
