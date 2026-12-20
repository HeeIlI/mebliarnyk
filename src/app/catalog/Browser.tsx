import type { CatalogBounds } from '../hotkeys/hotkeys';
import { Fragment, useState, type ChangeEvent } from 'react';
import { mmToCm, minorToMajor, type Point } from '@/domain';
import { Button, Select } from '@/ui';
import type { CatalogProduct } from '@/catalog';
import { presets } from '../inputs';
import { ProductGrid } from './ProductGrid';
const normalize = (text: string) =>
  text.normalize('NFC').toLocaleLowerCase('uk-UA').replaceAll(/[’'ʼ]/g, '').trim();
const ranges = [
  ['widthMm', 'Ширина'],
  ['depthMm', 'Глибина'],
  ['heightMm', 'Висота'],
  ['unitPriceMinor', 'Ціна'],
] as const;
export function Browser({
  items,
  choose,
  bounds,
}: {
  bounds?: CatalogBounds;
  items: CatalogProduct[];
  choose: (item: CatalogProduct, position?: Point) => void;
}) {
  const [values, set] = useState<Partial<Record<string, string>>>(() =>
    bounds
      ? {
          widthMmmax: String(mmToCm(bounds.widthMm)),
          depthMmmax: String(mmToCm(bounds.depthMm)),
          heightMmmax: String(mmToCm(bounds.heightMm)),
        }
      : {},
  );
  const field = (key: string) => ({
    value: values[key] ?? '',
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      set({ ...values, [key]: e.target.value }),
  });
  const distinct = (k: 'retailer' | 'categoryId' | 'currency') =>
    Array.from(new Set(items.map((i) => i[k]).filter((x): x is string => !!x)));
  const tokens = normalize(values.search ?? '').split(/\s+/);
  const filtered = items.filter((item) => {
    if (
      (values.category && item.categoryId !== values.category) ||
      (values.retailer && item.retailer !== values.retailer) ||
      (values.price && item.unitPriceMinor === undefined) ||
      (values.currency && item.currency !== values.currency)
    )
      return false;
    const text = normalize(
      [
        item.name,
        item.retailer,
        item.categoryId,
        ...[item.widthMm, item.depthMm, item.heightMm].map((n) =>
          n === undefined ? '' : mmToCm(n),
        ),
      ].join(' '),
    );
    if (!tokens.every((word) => text.includes(word))) return false;
    return ranges.every(([key]) => {
      const value = item[key],
        lo = values[key + 'min'],
        hi = values[key + 'max'];
      if (!lo && !hi) return true;
      if (value === undefined) return false;
      const n = key === 'unitPriceMinor' ? minorToMajor(value) : mmToCm(value);
      return (!lo || n >= Number(lo)) && (!hi || n <= Number(hi));
    });
  });
  function range(key: string, label: string) {
    return (['min', 'max'] as const).map((bound) => {
      const text =
        label + (bound === 'min' ? ' від' : ' до') + (key === 'unitPriceMinor' ? '' : ', см');
      return (
        <input
          key={bound}
          aria-label={text}
          placeholder={text}
          type="number"
          min={0}
          step="any"
          {...field(key + bound)}
        />
      );
    });
  }
  return (
    <>
      <input
        type="search"
        placeholder="Пошук за назвою чи розміром"
        aria-label="Пошук товарів"
        {...field('search')}
      />
      <div className="measurements">
        <Select label="Категорія" {...field('category')}>
          <option value="">Усі категорії</option>
          {distinct('categoryId').map((c) => (
            <option key={c} value={c}>
              {presets.find((p) => p.categoryId === c)?.name ?? c}
            </option>
          ))}
        </Select>
        <Select label="Магазин" {...field('retailer')}>
          <option value="">Усі магазини</option>
          {distinct('retailer').map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        {range('widthMm', 'Ширина')}
      </div>
      <details open={!!bounds}>
        <summary>Розміри та ціна</summary>
        <div className="measurements">
          {ranges.slice(1).map(([key, label]) => (
            <Fragment key={key}>{range(key, label)}</Fragment>
          ))}
          <Select label="Валюта" {...field('currency')}>
            <option value="">Усі валюти</option>
            {distinct('currency').map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <label className="pair">
            Є ціна
            <input
              type="checkbox"
              checked={!!values.price}
              onChange={(e) => set({ ...values, price: e.target.checked ? 'yes' : '' })}
            />
          </label>
        </div>
      </details>
      <div className="pair">
        <p aria-live="polite">Знайдено {filtered.length}</p>
        <Button onClick={() => set({})}>Скинути</Button>
      </div>
      {filtered.length > 0 ? (
        <ProductGrid key={JSON.stringify(values)} items={filtered} choose={choose} />
      ) : (
        <p>Змініть пошук або фільтри.</p>
      )}
    </>
  );
}
