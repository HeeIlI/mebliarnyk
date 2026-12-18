import { lazy, Suspense, memo, useEffect, useMemo, useState } from 'react';
import { formatAreaM2, formatLengthM, mmToCm, type Furniture } from '@/domain';
import { roomAreaMm2, roomBounds, selectWarnings } from '@/geometry';
import {
  addFurniture,
  commandMessages,
  deleteFurniture,
  deleteRoom,
  duplicateFurniture,
  getDocument,
  renameRoom,
  setFurnitureHidden,
  setFurnitureLocked,
  updateFurniture,
  useDocumentStore,
  useTransientStore,
  type CommandResult,
} from '@/state';
import { Boundary, Button, Field, Icon, NumberField, Panel } from '@/ui';
import { FurnitureArt } from './FurnitureArt';
import { activateMode, matchKey, report } from './hotkeys/hotkeys';
import { parseAngle, parseCm, presets } from './inputs';
import './panels.css';

const Catalog = lazy(async () => ({ default: (await import('./catalog')).Catalog }));
const Budget = lazy(() => import('./Budget').then((m) => ({ default: m.Budget })));
const Total = lazy(() => import('./Budget').then((m) => ({ default: m.BudgetTotal })));
const ui = useTransientStore.getState;
function add(
  input: Omit<Furniture, 'id' | 'position' | 'rotationDeg' | 'levelId' | 'mount' | 'elevationMm'>,
) {
  const { selection, viewCenter } = ui(),
    [active] = selection;
  const doc = getDocument();
  const levelId =
    ui().activeLevelId ?? Object.values(doc.levels).sort((a, b) => a.order - b.order)[0]?.id;
  if (!levelId) return;
  const roomId =
    active && doc.rooms[active]?.levelId === levelId
      ? active
      : Object.values(doc.rooms).find((r) => r.levelId === levelId)?.id;
  const box = roomId ? roomBounds(doc, roomId) : null;
  const { x, y } = box
    ? { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
    : viewCenter;
  const result = addFurniture({
    ...input,
    levelId,
    mount: 'floor',
    elevationMm: 0,
    rotationDeg: 0,
    position: { x: Math.round(x), y: Math.round(y) },
  });
  if (result.ok) ui().setTool('select');
  report(result);
}
const dimensions = (item: Pick<Furniture, 'widthMm' | 'depthMm' | 'heightMm'>) =>
  [item.widthMm, item.depthMm, item.heightMm]
    .map((n) => mmToCm(n).toLocaleString('uk-UA'))
    .join('×') + ' см';

function Library() {
  const [catalog, setCatalog] = useState(false);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (matchKey(event) !== 'catalog') return;
      event.preventDefault();
      activateMode('furnish');
      setCatalog(true);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <section className="panel library" aria-label="Меблі">
      <div className="tabs">
        <Button aria-pressed={!catalog} onClick={() => setCatalog(false)}>
          Бібліотека
        </Button>
        <Button aria-pressed={catalog} onClick={() => setCatalog(true)}>
          Каталог
        </Button>
      </div>
      <div data-selection="">
        {catalog ? (
          <Suspense fallback="Відкриваю каталог…">
            <Catalog add={add} />
          </Suspense>
        ) : (
          <div className="presets">
            {presets.map((p) => (
              <Button
                key={p.categoryId}
                aria-label={p.name}
                title={dimensions(p)}
                onClick={() => add(p)}
              >
                <FurnitureArt kind={p.categoryId} />
                <strong>{p.name}</strong>
                <small>{dimensions(p)}</small>
              </Button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

const ObjectRow = memo(function ObjectRow({
  id,
  name,
  size,
  room,
  hidden,
  locked,
}: {
  id: string;
  name: string;
  size: string;
  room?: boolean;
  hidden?: boolean;
  locked?: boolean;
}) {
  const selected = useTransientStore((s) => s.selection[0] === id);
  const warning = useDocumentStore((s) => {
    const w = selectWarnings(s.doc);
    return w.collisions.has(id) ? 'Перетин' : w.outside.has(id) ? 'Поза кімнатою' : '';
  });
  return (
    <Button
      className="object"
      icon={room ? 'room' : 'cube'}
      aria-pressed={selected}
      onClick={() => {
        ui().select([id]);
        ui().setTool('select');
      }}
    >
      <span>
        {name}
        <small>{size}</small>
        {(hidden || locked) && (
          <small>
            {[hidden && 'Приховано', locked && 'Заблоковано'].filter(Boolean).join(' · ')}
          </small>
        )}
      </span>
      {warning && (
        <span className="warning" aria-label={warning} title={warning}>
          <Icon name="warn" />
        </span>
      )}
    </Button>
  );
});

function Objects() {
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const furniture = useDocumentStore((s) => s.doc.furniture);
  const level = useTransientStore((s) => s.activeLevelId);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  const rows = useMemo(
    () =>
      Object.values(rooms)
        .filter((r) => !level || r.levelId === level)
        .map((room) => {
          const b = roomBounds({ ...getDocument(), nodes }, room.id);
          return (
            <ObjectRow
              key={room.id}
              id={room.id}
              name={room.name}
              size={formatLengthM(b.maxX - b.minX) + ' × ' + formatLengthM(b.maxY - b.minY)}
              room
            />
          );
        }),
    [rooms, level, nodes],
  );
  const items = Object.values(furniture).filter((f) => !level || f.levelId === level);
  return (
    <Panel title="Об’єкти на плані" icon="list">
      {!rows.length && !items.length ? (
        <p className="hint">Тут з’являться кімнати й меблі.</p>
      ) : (
        <div data-selection="">
          {rows}
          {items.map((f) => (
            <ObjectRow
              key={f.id}
              id={f.id}
              name={f.name}
              size={dimensions(f)}
              hidden={f.hidden}
              locked={f.locked}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}

const error = (r: CommandResult) => (r.ok ? undefined : commandMessages[r.reason]);
const fields = [
  ['widthMm', 'Ширина, см'],
  ['depthMm', 'Глибина, см'],
  ['heightMm', 'Висота, см'],
  ['rotationDeg', 'Поворот, °'],
] as const;
function FurnitureEditor({ item }: { item: Furniture }) {
  const { id, product } = item;
  const warnings = useDocumentStore((s) => selectWarnings(s.doc));
  return (
    <>
      <Field
        label="Назва предмета"
        value={item.name}
        key={item.name}
        commit={(name) => error(updateFurniture(id, { name }, { mergeKey: 'name:' + id }))}
      />
      <fieldset className="measurements" disabled={item.locked}>
        {fields.map(([key, label]) => {
          const angle = key === 'rotationDeg';
          const value = angle ? item.rotationDeg : mmToCm(item[key]);
          return (
            <NumberField
              key={key + value}
              unit={angle ? '°' : 'см'}
              label={label}
              value={String(value).replace('.', ',')}
              commit={(text, mergeKey) => {
                const n = angle ? parseAngle(text) : parseCm(text, 'mm');
                if (n === undefined)
                  return angle
                    ? 'Введіть кут у градусах.'
                    : 'Від 1 до 2 000 см із точністю до 1 мм.';
                return error(updateFurniture(id, { [key]: n }, { mergeKey }));
              }}
            />
          );
        })}
      </fieldset>
      {product?.sourceUrl && (
        <a href={product.sourceUrl} target="_blank" rel="noopener noreferrer">
          {product.name} ↗
        </a>
      )}
      {warnings.collisions.has(id) && <p className="overlap">Перетин з меблями або стіною</p>}
      {warnings.outside.has(id) && <p className="warning">Поза кімнатою</p>}
      <div className="item-actions">
        <Button onClick={() => report(setFurnitureLocked(id, !item.locked))}>
          {item.locked ? 'Розблокувати предмет' : 'Заблокувати предмет'}
        </Button>
        <Button onClick={() => report(setFurnitureHidden(id, !item.hidden))}>
          {item.hidden ? 'Показати предмет' : 'Приховати предмет'}
        </Button>
        <Button icon="copy" onClick={() => report(duplicateFurniture(id))}>
          Дублювати
        </Button>
        <Button
          disabled={item.locked}
          className="remove"
          icon="trash"
          onClick={() => report(deleteFurniture(id))}
        >
          Видалити
        </Button>
      </div>
    </>
  );
}
function Properties() {
  const id = useTransientStore((s) => s.selection[0]);
  const item = useDocumentStore((s) => (id ? s.doc.furniture[id] : undefined));
  const room = useDocumentStore((s) => (id ? s.doc.rooms[id] : undefined));
  const epoch = useDocumentStore((s) => s.epoch);
  const areasChanged = useDocumentStore((s) => s.doc.nodes);
  const thicknessChanged = useDocumentStore((s) => s.doc.walls);
  const area = useMemo(
    () =>
      room
        ? formatAreaM2(
            roomAreaMm2(
              { ...getDocument(), nodes: areasChanged, walls: thicknessChanged },
              room.id,
            ),
          )
        : null,
    [room, areasChanged, thicknessChanged],
  );
  return (
    <Panel title="Властивості" icon="edit">
      {item ? (
        <FurnitureEditor key={epoch + ':' + item.id} item={item} />
      ) : room ? (
        <>
          <Field
            key={epoch + ':' + room.id + ':' + room.name}
            label="Назва кімнати"
            value={room.name}
            commit={(name) => error(renameRoom(room.id, name))}
          />
          <div className="pair">
            Площа підлоги <strong>{area}</strong>
          </div>
          <Button icon="trash" className="remove" onClick={() => report(deleteRoom(room.id))}>
            Видалити кімнату
          </Button>
        </>
      ) : (
        <p className="hint">Виберіть кімнату або предмет на плані чи у списку об’єктів.</p>
      )}
    </Panel>
  );
}

function useHasItems() {
  return useDocumentStore((s) => Object.keys(s.doc.furniture).length > 0);
}
export function BudgetTotal() {
  return useHasItems() ? (
    <Suspense>
      <Total />
    </Suspense>
  ) : (
    <span className="status-budget">
      <Icon name="budget" />—
    </span>
  );
}
export function LeftPanels() {
  return (
    <>
      <Boundary>
        <Library />
      </Boundary>
      <Boundary>
        <Objects />
      </Boundary>
    </>
  );
}
export function RightPanels() {
  return (
    <>
      <Boundary>
        <Properties />
      </Boundary>
      <Boundary>
        {useHasItems() ? (
          <Suspense>
            <Budget />
          </Suspense>
        ) : (
          <Panel title="Кошторис" icon="budget">
            <p className="hint">Поки що порожньо</p>
          </Panel>
        )}
      </Boundary>
    </>
  );
}
