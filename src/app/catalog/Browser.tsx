import { Materials } from './Materials';
import type { CatalogBounds } from '../hotkeys/hotkeys';
import { Fragment, useState, type ChangeEvent } from 'react';
import { mmToCm, minorToMajor, type Point } from '@/domain';
import { Button, Select } from '@/ui';
import { loadCatalogIndex, searchCatalog, fits, type CatalogProduct } from '@/catalog';

import { ProductGrid } from './ProductGrid';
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
  surface,
}: {
  bounds?: CatalogBounds;
  surface?: string;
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
  if (values.source === 'materials') return <Materials target={surface} back={() => set({})} />;
  const index = loadCatalogIndex();
  const query = values.search ?? '';
  const manual = searchCatalog(query, {}, items);
  const generic =
    values.source === 'models' ||
    values.style ||
    values.category ||
    bounds ||
    (!manual.length && query);
  const candidates = generic
    ? searchCatalog(query, { styleId: values.style, categoryId: values.category })
    : [];
  const filtered = [
    ...(values.source === 'models' || values.style ? [] : manual),
    ...candidates,
  ].filter((item) => {
    if (
      (values.category && item.categoryId !== values.category) ||
      (values.retailer && item.retailer !== values.retailer) ||
      (values.price && item.unitPriceMinor === undefined) ||
      (values.currency && item.currency !== values.currency)
    )
      return false;
    const rotated =
      bounds &&
      values.widthMmmax === String(mmToCm(bounds.widthMm)) &&
      values.depthMmmax === String(mmToCm(bounds.depthMm)) &&
      fits(item, { w: bounds.widthMm, d: bounds.depthMm, h: bounds.heightMm });
    return ranges.every(([key]) => {
      const value = item[key],
        lo = values[key + 'min'],
        hi = values[key + 'max'];
      if (!lo && !hi) return true;
      if (rotated && !lo && (key === 'widthMm' || key === 'depthMm')) return true;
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
      <div className="measurements">
        <Select label="Джерело моделей" {...field('source')}>
          <option value="">Зразки й пошук</option>
          <option value="models">Типові · {index.items.length}</option>
          <option value="materials">Матеріали</option>
        </Select>
        <Select label="Стиль меблів" {...field('style')}>
          <option value="">Усі стилі</option>
          {index.styles.map((style) => (
            <option value={style.id} key={style.id}>
              {style.name}
            </option>
          ))}
        </Select>
      </div>
      <input
        type="search"
        placeholder="Пошук за назвою чи розміром"
        aria-label="Пошук товарів"
        {...field('search')}
      />
      <div className="measurements">
        <Select label="Категорія" {...field('category')}>
          <option value="">Усі категорії</option>
          {Array.from(new Set(index.categories.map((c) => c.group))).map((group) => (
            <optgroup key={group} label={group}>
              {index.categories
                .filter((c) => c.group === group)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
          {distinct('categoryId')
            .filter((id) => !index.categories.some((c) => c.id === id))
            .map((id) => (
              <option key={id} value={id}>
                {id}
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
