import { describe, expect, it } from 'vitest';
import apartment from '../../fixtures/v1/apartment-2-levels.json';
import catalog from '../../public/catalog/catalog.json';
import {
  getParametricGenerator,
  parametricGenerators,
  Slug,
  type ParametricParameter,
} from './index';

describe('the parametric furniture contract', () => {
  it('covers the Build 2 categories and migrated category IDs', () => {
    const required = [
      'sofa',
      'sofa-corner',
      'armchair',
      'pouf',
      'bed',
      'bunk-bed',
      'kids-bed',
      'crib',
      'nightstand',
      'dresser',
      'wardrobe',
      'wardrobe-sliding',
      'shelf',
      'bookcase',
      'tv-stand',
      'sideboard',
      'desk',
      'office-chair',
      'dining-table',
      'coffee-table',
      'chair',
      'bar-stool',
      'kitchen-base',
      'kitchen-wall',
      'kitchen-tall',
      'kitchen-island',
      'fridge',
      'stove',
      'oven',
      'dishwasher',
      'washer',
      'sink-vanity',
      'toilet',
      'bathtub',
      'shower',
      'radiator',
      'rug',
      'curtain',
      'mirror',
      'wall-art',
      'plant',
      'lamp-floor',
      'lamp-table',
      'lamp-pendant',
      'lamp-spot',
      'lamp-track',
      'lamp-wall',
      'table',
      'custom',
    ];
    expect(Object.keys(parametricGenerators)).toEqual(expect.arrayContaining(required));
  });

  it('resolves the agreed sofa defaults and accepts valid overrides', () => {
    const sofa = parametricGenerators.sofa;
    expect(sofa.paramsSchema.parse({})).toEqual({
      seats: 3,
      arms: 'both',
      legs: 'wood',
      cushions: true,
    });
    expect(sofa.paramsSchema.parse({ seats: 5, arms: 'left', cushions: false })).toEqual({
      seats: 5,
      arms: 'left',
      legs: 'wood',
      cushions: false,
    });
    expect(Object.keys(sofa.materialSlots)).toEqual(['upholstery', 'legs']);
  });

  it('resolves the categories in the v1 apartment and the current catalog', () => {
    for (const item of [...Object.values(apartment.furniture), ...catalog]) {
      expect(getParametricGenerator(item.categoryId), item.categoryId).toBeDefined();
    }
  });

  it.each([
    { seats: 0 },
    { seats: 6 },
    { seats: 2.5 },
    { seats: '3' },
    { arms: 'both-sides' },
    { cushions: 'false' },
    { width: 1200 },
  ])('rejects invalid sofa parameters %j', (params) =>
    expect(parametricGenerators.sofa.paramsSchema.safeParse(params).success).toBe(false),
  );

  it('exposes valid defaults, Ukrainian labels and document-safe keys for every generator', () => {
    for (const [id, generator] of Object.entries(parametricGenerators)) {
      expect(Slug.safeParse(id).success).toBe(true);
      const defaults: Record<string, unknown> = generator.paramsSchema.parse({});
      expect(Object.keys(generator.parameters).length).toBeGreaterThan(0);
      expect(Object.keys(generator.parameters).length).toBeLessThanOrEqual(24);
      const parameters: Readonly<Record<string, ParametricParameter>> = generator.parameters;
      for (const [key, parameter] of Object.entries(parameters)) {
        expect(Slug.safeParse(key).success).toBe(true);
        expect(parameter.label).toMatch(/[А-Яа-яЄєІіЇїҐґ]/);
        expect(defaults[key]).toBe(parameter.default);
        if (parameter.type === 'integer') {
          expect(generator.paramsSchema.safeParse({ [key]: parameter.min }).success).toBe(true);
          expect(generator.paramsSchema.safeParse({ [key]: parameter.max }).success).toBe(true);
          expect(generator.paramsSchema.safeParse({ [key]: parameter.max + 1 }).success).toBe(
            false,
          );
        }
      }
      expect(Object.keys(generator.materialSlots).length).toBeGreaterThan(0);
      expect(Object.keys(generator.materialSlots).length).toBeLessThanOrEqual(12);
      for (const [key, slot] of Object.entries(generator.materialSlots)) {
        expect(Slug.safeParse(key).success).toBe(true);
        expect(Slug.safeParse(slot.defaultMaterialId).success).toBe(true);
        expect(slot.label).toMatch(/[А-Яа-яЄєІіЇїҐґ]/);
      }
    }
  });

  it('provides mount defaults and only resolves own generator IDs', () => {
    expect(getParametricGenerator('sofa')?.mount).toBe('floor');
    expect(getParametricGenerator('kitchen-wall')?.mount).toBe('wall');
    expect(getParametricGenerator('lamp-pendant')?.mount).toBe('ceiling');
    expect(getParametricGenerator('custom')).toBe(parametricGenerators.custom);
    expect(getParametricGenerator('unknown')).toBeUndefined();
    expect(getParametricGenerator('constructor')).toBeUndefined();
  });
});
