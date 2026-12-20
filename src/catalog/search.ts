import { mmToCm } from '@/domain';
import { loadCatalogIndex } from './families';
import type { CatalogProduct } from './index';
const aliases = new Map([
  ['софа', 'диван'],
  ['гардероб', 'шафа'],
  ['тумбочка', 'тумба'],
  ['кровать', 'ліжко'],
]);
const tokens = (input: string) =>
  input
    .toLowerCase()
    .replaceAll('ґ', 'г')
    .replace(/[ʼ’']/g, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace('світильник стельовий', 'люстра')
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean)
    .map((t) => aliases.get(t) ?? t);
const grams = (s: string) => Array.from({ length: s.length - 2 }, (_, i) => s.slice(i, i + 3));
function index(items: CatalogProduct[]) {
  return items.map((item) => {
    const words = tokens(
      [
        item.name,
        item.retailer,
        item.categoryId,
        ...[item.widthMm, item.depthMm, item.heightMm].map((n) =>
          n === undefined ? '' : mmToCm(n),
        ),
      ].join(' '),
    );
    return { item, words, parts: new Set(words.flatMap(grams)) };
  });
}
const cache = new WeakMap<CatalogProduct[], ReturnType<typeof index>>();
type Filters = {
  categoryId?: string;
  styleId?: string;
  retailer?: string;
  hasPrice?: boolean;
  fits?: { w: number; d: number; h: number };
};
export function fits(item: CatalogProduct, box: NonNullable<Filters['fits']>) {
  const { widthMm: w, depthMm: d, heightMm: h } = item;
  return !!(
    w &&
    d &&
    h &&
    h <= box.h &&
    ((w <= box.w && d <= box.d) || (d <= box.w && w <= box.d))
  );
}
export function searchCatalog(
  query: string,
  filters: Filters = {},
  items = loadCatalogIndex().items,
) {
  const rows = cache.get(items) ?? index(items);
  cache.set(items, rows);
  const terms = tokens(query).map((text) => ({ text, parts: grams(text) }));
  const results: { item: CatalogProduct; score: number }[] = [];
  for (const { item, words, parts } of rows) {
    if (
      (filters.categoryId && item.categoryId !== filters.categoryId) ||
      (filters.styleId && !item.styleIds?.includes(filters.styleId)) ||
      (filters.retailer && item.retailer !== filters.retailer) ||
      (filters.hasPrice && item.unitPriceMinor === undefined) ||
      (filters.fits && !fits(item, filters.fits))
    )
      continue;
    let score = 0;
    for (const term of terms) {
      if (words.includes(term.text)) score += 10;
      else if (/^\d+$/.test(term.text)) {
        score = -1;
        break;
      } else if (words.some((w) => w.startsWith(term.text))) score += 5;
      else if (
        term.parts.length >= 2 &&
        term.parts.filter((p) => parts.has(p)).length >= term.parts.length / 2
      )
        score++;
      else {
        score = -1;
        break;
      }
    }
    if (score >= 0) results.push({ item, score });
  }
  return results.sort((a, b) => b.score - a.score).map((r) => r.item);
}
