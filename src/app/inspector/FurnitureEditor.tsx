import { LengthField } from './LengthField';
import { useState } from 'react';
import { cmToMm, formatMoney, isMm, mmToCm, MAX_FURNITURE_SIZE_MM, type Furniture } from '@/domain';
import { selectWarnings } from '@/geometry';
import {
  commandMessages,
  deleteFurniture,
  duplicateFurniture,
  moveFurniture,
  setFurnitureHidden,
  setFurnitureLocked,
  updateFurniture,
  useDocumentStore,
  type CommandResult,
} from '@/state';
import { Button, Field } from '@/ui';
import { openCatalog } from '../hotkeys/hotkeys';
import { parseAngle, parseCm, presets } from '../inputs';
import { FurnitureDetails } from './FurnitureDetails';
import { ProductReplacement } from './ProductReplacement';

const error = (r: CommandResult) => (r.ok ? undefined : commandMessages[r.reason]);
const fields = [
  ['widthMm', 'Ширина, см'],
  ['depthMm', 'Глибина, см'],
  ['heightMm', 'Висота, см'],
  ['rotationDeg', 'Поворот, °'],
] as const;

const mounts = { floor: 'На підлозі', wall: 'На стіні', ceiling: 'На стелі' };
const cm = (mm: number) => String(mmToCm(mm)).replace('.', ',');

export function FurnitureEditor({ item }: { item: Furniture }) {
  const { id, product, widthMm, depthMm, heightMm } = item;
  const [lock, setLock] = useState(false);
  const [failure, setFailure] = useState<string>();
  const collision = useDocumentStore((s) => selectWarnings(s.doc).collisions.has(id));
  const outside = useDocumentStore((s) => selectWarnings(s.doc).outside.has(id));
  const category = presets.find((p) => p.categoryId === item.categoryId)?.name ?? item.categoryId;
  const apply = (r: CommandResult) => setFailure(error(r));
  return (
    <>
      <Field
        label="Назва предмета"
        value={item.name}
        key={item.name}
        commit={(name) => error(updateFurniture(id, { name }))}
      />
      <p className="hint">
        {category} · {mounts[item.mount]} · над підлогою {cm(item.elevationMm)} см
      </p>
      <fieldset className="measurements" disabled={item.locked}>
        {fields.map(([key, label]) => {
          const angle = key === 'rotationDeg';
          const value = angle ? String(item.rotationDeg).replace('.', ',') : cm(item[key]);
          return (
            <LengthField
              key={key + value}
              label={label}
              unit={angle ? '°' : 'см'}
              value={value}
              commit={(text, mergeKey) => {
                const n = angle ? parseAngle(text) : parseCm(text, 'mm');
                if (n === undefined)
                  return angle
                    ? 'Введіть кут у градусах.'
                    : 'Від 1 до 2 000 см із точністю до 1 мм.';
                if (!lock || angle) return error(updateFurniture(id, { [key]: n }, { mergeKey }));
                const scaled = (size: number) => Math.round((size * n) / item[key]);
                const next = {
                  widthMm: scaled(widthMm),
                  depthMm: scaled(depthMm),
                  heightMm: scaled(heightMm),
                };
                if (
                  Object.values(next).some(
                    (size) => size < cmToMm(1) || size > MAX_FURNITURE_SIZE_MM,
                  )
                )
                  return 'З такими пропорціями один із розмірів виходить за межі 1–2 000 см.';
                return error(updateFurniture(id, next, { mergeKey }));
              }}
            />
          );
        })}
        {(['x', 'y'] as const).map((axis) => (
          <LengthField
            key={axis + item.position[axis]}
            label={axis.toUpperCase() + ', см'}
            value={cm(item.position[axis])}
            commit={(text, mergeKey) => {
              const n = parseAngle(text);
              const mm = n === undefined ? NaN : cmToMm(n);
              if (!isMm(mm) || mmToCm(mm) !== n) return 'Вкажіть координату з точністю до 1 мм.';
              return error(moveFurniture(id, { ...item.position, [axis]: mm }, { mergeKey }));
            }}
          />
        ))}
      </fieldset>
      <label className="pair">
        Зберігати пропорції
        <input
          type="checkbox"
          disabled={item.locked}
          checked={lock}
          onChange={(e) => setLock(e.target.checked)}
        />
      </label>
      <div className="item-actions">
        {([-90, 90] as const).map((angle) => {
          const label = angle < 0 ? '−90°' : '+90°';
          return (
            <Button
              key={angle}
              aria-label={'Повернути на ' + label}
              disabled={item.locked}
              onClick={() => apply(updateFurniture(id, { rotationDeg: item.rotationDeg + angle }))}
            >
              {label}
            </Button>
          );
        })}
      </div>
      {collision && <p className="overlap">Перетин з меблями або стіною</p>}
      {outside && <p className="warning">Поза кімнатою</p>}
      <div className="item-actions">
        <Button onClick={() => apply(setFurnitureLocked(id, !item.locked))}>
          {item.locked ? 'Розблокувати предмет' : 'Заблокувати предмет'}
        </Button>
        <Button onClick={() => apply(setFurnitureHidden(id, !item.hidden))}>
          {item.hidden ? 'Показати предмет' : 'Приховати предмет'}
        </Button>
        <Button icon="copy" onClick={() => apply(duplicateFurniture(id))}>
          Дублювати
        </Button>
        <Button
          disabled={item.locked}
          className="remove"
          icon="trash"
          onClick={() => apply(deleteFurniture(id))}
        >
          Видалити
        </Button>
      </div>
      {failure && <p role="alert">{failure}</p>}
      {product && (
        <>
          <h3>Товар</h3>
          {product.sourceUrl ? (
            <a href={product.sourceUrl} target="_blank" rel="noopener noreferrer">
              {product.name} ↗
            </a>
          ) : (
            <span>{product.name}</span>
          )}
          <div className="pair money">
            <span>{product.retailer}</span>
            <strong>
              {product.unitPriceMinor !== undefined && product.currency
                ? formatMoney(product.unitPriceMinor, product.currency)
                : 'Без ціни'}
            </strong>
          </div>
          {product.observedAt && (
            <small>
              Дані на{' '}
              {new Date(product.observedAt).toLocaleDateString('uk-UA', { timeZone: 'UTC' })}
            </small>
          )}
          <Field
            key={'qty' + product.quantity}
            label="Кількість, шт."
            value={String(product.quantity)}
            commit={(text) => {
              const quantity = Number(text);
              if (!/^\d+$/.test(text.trim()) || !Number.isSafeInteger(quantity) || quantity < 1)
                return 'Введіть додатне ціле число.';
              return error(updateFurniture(id, { product: { ...product, quantity } }));
            }}
          />
        </>
      )}
      <FurnitureDetails item={item} error={setFailure} />
      <ProductReplacement key={product?.productId} item={item} />
      <Button icon="search" onClick={() => openCatalog({ widthMm, depthMm, heightMm })}>
        Знайти схожі за розміром
      </Button>
    </>
  );
}
