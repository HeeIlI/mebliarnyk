import { z } from 'zod';
import { Furniture, getParametricGenerator, mmToCm, Name, Slug, type Point } from '@/domain';
import categoryData from '../../data/catalog/categories.csv?raw';
import styleData from '../../data/catalog/styles.csv?raw';
import type { CatalogProduct } from './index';

function rows<T>(csv: string, schema: z.ZodType<T>) {
  const ids = new Set<string>();
  return csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line, i) => {
      const fields = line.split(',');
      const id = fields[0] ?? '';
      if (ids.has(id)) throw Error('Duplicate ID at line ' + (i + 2));
      ids.add(id);
      return schema.parse(fields);
    });
}
const dimension = z.coerce.number().int().min(1).max(6000);
const categories = rows(
  categoryData,
  z.tuple([Slug, Name, Name, dimension, dimension]).rest(dimension),
).map(([id, name, group, depthMm, heightMm, ...widths]) => {
  const generator = getParametricGenerator(id);
  if (!generator || !widths.length || new Set(widths).size !== widths.length)
    throw Error('Invalid category ' + id);
  return {
    id,
    name,
    group,
    depthMm,
    heightMm,
    widths,
    mount: generator.mount,
    slot: Object.keys(generator.materialSlots)[0],
  };
});
const styles = rows(styleData, z.tuple([Slug, Name, Slug])).map(([id, name, finish]) => ({
  id,
  name,
  finish,
}));
export const getCategory = (id: string) => categories.find((c) => c.id === id);
function generate() {
  const items: CatalogProduct[] = [];
  for (const c of categories)
    for (const widthMm of c.widths)
      for (const style of styles) {
        items.push({
          id: c.id + '-' + widthMm + '-' + style.id,
          categoryId: c.id,
          name: c.name + ' ' + mmToCm(widthMm) + ' см · ' + style.name,
          sourceId: 'own-work',
          kind: 'generic',
          styleIds: [style.id],
          widthMm,
          depthMm: c.depthMm,
          heightMm: c.heightMm,
          materials: c.slot ? { [c.slot]: style.finish } : undefined,
        });
      }
  return { version: 1, categories, styles, items };
}
let index: ReturnType<typeof generate> | undefined;
export const loadCatalogIndex = () => (index ??= generate());
export const loadProduct = (id: string) => loadCatalogIndex().items.find((p) => p.id === id);
export function toFurnitureInput(item: CatalogProduct, position: Point, levelId: string) {
  const {
    id,
    styleIds: _styles,
    kind: _kind,
    sourceId: _source,
    retailer,
    observedAt,
    productUrl,
    unitPriceMinor,
    currency,
    ...fields
  } = item;
  const candidate = Furniture.omit({ id: true }).safeParse({
    ...fields,
    position,
    levelId,
    mount: getCategory(item.categoryId)?.mount ?? 'floor',
    elevationMm: 0,
    rotationDeg: 0,
    product: {
      productId: id,
      name: item.name,
      retailer,
      sourceUrl: productUrl,
      unitPriceMinor,
      currency,
      observedAt,
      quantity: 1,
    },
  });
  return candidate.success ? candidate.data : undefined;
}
