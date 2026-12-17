import * as z from 'zod';
import { EntityId, Furniture, Name, MAX_LINE_MINOR, ProductSnapshot } from '@/domain';
export { Catalog } from './Catalog';

export const CatalogProduct = z
  .strictObject({
    id: EntityId,
    sourceId: z.literal('manual-test'),
    name: Name,
    categoryId: Furniture.shape.categoryId,
    retailer: ProductSnapshot.shape.retailer.unwrap(),
    productUrl: ProductSnapshot.shape.sourceUrl.unwrap(),
    widthMm: Furniture.shape.widthMm.optional(),
    depthMm: Furniture.shape.depthMm.optional(),
    heightMm: Furniture.shape.heightMm.optional(),
    unitPriceMinor: ProductSnapshot.shape.unitPriceMinor.unwrap().max(MAX_LINE_MINOR).optional(),
    currency: ProductSnapshot.shape.currency,
    observedAt: ProductSnapshot.shape.observedAt.unwrap(),
  })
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
