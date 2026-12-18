import { useEffect, useState } from 'react';
import { cmToMm, formatMoney, MAX_FURNITURE_SIZE_MM, mmToCm, type Furniture } from '@/domain';
import { Button, Dialog } from '@/ui';
import { type CatalogProduct, loadCatalog, snapshot } from '@/catalog';

type Props = {
  add: (
    input: Omit<Furniture, 'id' | 'position' | 'rotationDeg' | 'levelId' | 'mount' | 'elevationMm'>,
  ) => void;
};
type Result = Awaited<ReturnType<typeof loadCatalog>>;
const dimensions = ['widthMm', 'depthMm', 'heightMm'] as const;
const labels = { widthMm: 'ширину', depthMm: 'глибину', heightMm: 'висоту' };

function placement(item: CatalogProduct, data?: FormData) {
  function read(key: (typeof dimensions)[number]) {
    if (item[key] !== undefined) return item[key];
    const value = data?.get(key);
    if (typeof value !== 'string' || !/^\d+(?:[.,]0+)?$/.test(value.trim())) return;
    const cm = Number(value.replace(',', '.'));
    if (cm > 0 && cm <= mmToCm(MAX_FURNITURE_SIZE_MM)) return cmToMm(cm);
  }
  const widthMm = read('widthMm'),
    depthMm = read('depthMm'),
    heightMm = read('heightMm');
  if (widthMm && depthMm && heightMm)
    return {
      widthMm,
      depthMm,
      heightMm,
      categoryId: item.categoryId,
      name: item.name,
      product: snapshot(item),
    };
}

function Measurements({ item, add, close }: Props & { item: CatalogProduct; close: () => void }) {
  const [error, setError] = useState(false);
  const missing = dimensions.filter((key) => item[key] === undefined);
  const [first] = missing;
  return (
    <Dialog
      title={
        first && missing.length === 1 ? 'Вкажіть ' + labels[first] + ', см' : 'Вкажіть розміри, см'
      }
      close={close}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const input = placement(item, new FormData(event.currentTarget));
          if (!input) {
            setError(true);
            return;
          }
          add(input);
          close();
        }}
      >
        <p>{item.name}</p>
        {missing.map((key) => (
          <label className="field" key={key}>
            <span>Вкажіть {labels[key]}, см</span>
            <input
              inputMode="decimal"
              name={key}
              maxLength={8}
              required
              onChange={() => setError(false)}
            />
          </label>
        ))}
        {error && (
          <p role="alert">Введіть ціле число від 1 до {mmToCm(MAX_FURNITURE_SIZE_MM)} см.</p>
        )}
        <footer>
          <Button onClick={close}>Скасувати</Button>
          <Button type="submit" className="primary">
            Додати
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}

export function Catalog({ add }: Props) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<Result | null>();
  const [pending, setPending] = useState<CatalogProduct>();
  useEffect(() => {
    const controller = new AbortController();
    void loadCatalog(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult(data);
      },
      () => {
        if (!controller.signal.aborted) setResult(null);
      },
    );
    return () => controller.abort();
  }, [attempt]);
  return (
    <div className="catalog">
      <p>Тестовий каталог · Ціни для прикладу</p>
      {result === undefined ? (
        <p>Завантажую каталог…</p>
      ) : result === null ? (
        <>
          <p role="alert">Не вдалося завантажити каталог.</p>
          <Button
            onClick={() => {
              setResult(undefined);
              retry((n) => n + 1);
            }}
          >
            Повторити
          </Button>
        </>
      ) : (
        <>
          {result.skipped > 0 && (
            <p role="alert">Пропущено некоректних або повторних записів — {result.skipped}.</p>
          )}
          {!result.items.length && <p>Поки що немає товарів.</p>}
          {result.items.map((item) => (
            <article key={item.id}>
              <h3>{item.name}</h3>
              <p>
                {dimensions
                  .map((key) =>
                    item[key] === undefined ? '?' : mmToCm(item[key]).toLocaleString('uk-UA'),
                  )
                  .join(' × ')}{' '}
                см
              </p>
              <strong>
                {item.unitPriceMinor !== undefined && item.currency
                  ? formatMoney(item.unitPriceMinor, item.currency)
                  : 'Ціна невідома'}
              </strong>
              <a
                href={item.productUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={item.name + ' на сайті ' + item.retailer}
              >
                {item.retailer} ↗
              </a>
              <Button
                className="primary"
                icon="plus"
                aria-label={'Додати ' + item.name}
                onClick={() => {
                  const input = placement(item);
                  if (input) add(input);
                  else setPending(item);
                }}
              >
                Додати
              </Button>
            </article>
          ))}
        </>
      )}
      {pending && <Measurements item={pending} add={add} close={() => setPending(undefined)} />}
    </div>
  );
}
