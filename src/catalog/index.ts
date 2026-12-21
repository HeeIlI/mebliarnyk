import * as z from 'zod';
import { Slug, EntityId, Furniture, Name, MAX_LINE_MINOR, ProductSnapshot } from '@/domain';

const retailerSources = {
  'epicentr-manual': { retailer: 'Епіцентр', origin: 'https://epicentrk.ua', path: '/ua/shop/' },
  'epicentr-ua': { retailer: 'Епіцентр', origin: 'https://epicentrk.ua', path: '/ua/shop/' },
  'brwmania-ua': { retailer: 'BRWMania', origin: 'https://brwmania.com.ua', path: '/ua/' },
  'jysk-ua': { retailer: 'JYSK', origin: 'https://jysk.ua', path: '/' },
  'mebelok-ua': { retailer: 'МебельОК', origin: 'https://www.mebelok.com', path: '/uk-ua/' },
  'svit-matrasiv-ua': {
    retailer: 'Світ Матраців',
    origin: 'https://svit-matrasiv.com.ua',
    path: '/ua/',
  },
};

export const CatalogProduct = z
  .strictObject({
    id: EntityId,
    sourceId: z.enum([
      'manual-test',
      'own-work',
      'epicentr-manual',
      'epicentr-ua',
      'brwmania-ua',
      'jysk-ua',
      'mebelok-ua',
      'svit-matrasiv-ua',
    ]),
    kind: z.enum(['generic', 'product']).optional(),
    styleIds: z.array(Slug).optional(),
    materials: Furniture.shape.materials,
    params: Furniture.shape.params,
    modelId: Furniture.shape.modelId,
    name: Name,
    categoryId: Furniture.shape.categoryId,
    retailer: ProductSnapshot.shape.retailer,
    productUrl: ProductSnapshot.shape.sourceUrl,
    widthMm: Furniture.shape.widthMm.optional(),
    depthMm: Furniture.shape.depthMm.optional(),
    heightMm: Furniture.shape.heightMm.optional(),
    unitPriceMinor: ProductSnapshot.shape.unitPriceMinor.unwrap().max(MAX_LINE_MINOR).optional(),
    currency: ProductSnapshot.shape.currency,
    observedAt: ProductSnapshot.shape.observedAt,
  })
  .refine((p) =>
    p.sourceId === 'own-work'
      ? p.kind === 'generic' &&
        !p.retailer &&
        !p.productUrl &&
        !p.observedAt &&
        p.unitPriceMinor === undefined &&
        !p.currency
      : !!p.retailer && !!p.productUrl && !!p.observedAt && p.kind !== 'generic',
  )
  .refine(
    (product) => {
      if (product.sourceId === 'manual-test' || product.sourceId === 'own-work') return true;
      const source = retailerSources[product.sourceId];
      if (product.retailer !== source.retailer || !product.productUrl) return false;
      const url = URL.parse(product.productUrl);
      return (
        url !== null &&
        url.origin === source.origin &&
        url.pathname.startsWith(source.path) &&
        url.pathname.length > source.path.length &&
        !url.username &&
        !url.password
      );
    },
    { path: ['productUrl'] },
  )
  .refine((product) => product.unitPriceMinor === undefined || product.currency !== undefined, {
    path: ['currency'],
  });
export type CatalogProduct = z.infer<typeof CatalogProduct>;

export function snapshot(product: CatalogProduct): ProductSnapshot {
  const { id, name, retailer, productUrl, unitPriceMinor, currency, observedAt } = product;
  return ProductSnapshot.parse({
    productId: id,
    name,
    retailer,
    sourceUrl: productUrl,
    ...(unitPriceMinor !== undefined ? { unitPriceMinor } : {}),
    ...(currency ? { currency } : {}),
    observedAt,
    quantity: 1,
  });
}
export async function loadCatalog(signal?: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'catalog/catalog.json', { signal });
  if (!response.ok) throw new Error('Catalog request failed');
  const records = z.array(z.unknown()).parse(await response.json());
  const items: CatalogProduct[] = [];
  const ids = new Set<string>();
  for (const raw of records) {
    const row = CatalogProduct.safeParse(raw);
    if (!row.success || ids.has(row.data.id)) continue;
    ids.add(row.data.id);
    items.push(row.data);
  }
  return { items, skipped: records.length - items.length };
}
export { loadCatalogIndex, loadProduct, getCategory, toFurnitureInput } from './families';
const path = z.string().regex(/^textures\/[a-z0-9-]+\/(base|normal|orm)\.webp$/);
const material = z.strictObject({
  id: Slug,
  name: Name,
  kind: Slug,
  sourceId: Slug,
  colorHex: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  maps: z.strictObject({ base: path, normal: path, orm: path }).optional(),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
});
export async function loadMaterials() {
  const res = await fetch(import.meta.env.BASE_URL + 'catalog/materials.json');
  if (!res.ok) throw Error('Materials unavailable');
  return z.array(material).parse(await res.json());
}
export { searchCatalog, fits } from './search';
