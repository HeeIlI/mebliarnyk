import { MultiInspector } from './inspector/MultiInspector';
import { UnderlayInspector } from './inspector/UnderlayInspector';
import { FurnitureEditor } from './inspector/FurnitureEditor';
import { RoomInspector } from './inspector/RoomInspector';
import { ZoneRows, ZoneInspector } from './inspector/ZoneInspector';
import { ProjectInspector } from './inspector/ProjectInspector';
import { WallInspector } from './inspector/WallInspector';
import { OpeningInspector } from './inspector/OpeningInspector';
import { lazy, Suspense, memo, useRef, useEffect, useMemo, useState } from 'react';
import {
  getParametricGenerator,
  formatLengthM,
  mmToCm,
  type Point,
  type Furniture,
  type Underlay,
} from '@/domain';
import { roomBounds, selectWarnings } from '@/geometry';
import { addFurniture, getDocument, useDocumentStore, useTransientStore } from '@/state';
import { Boundary, Button, Icon, type IconName, Panel } from '@/ui';
import { FurnitureArt } from './FurnitureArt';
import { type CatalogBounds, activateMode, openCatalog, matchKey, report } from './hotkeys/hotkeys';
import { presets } from './inputs';
import './panels.css';

const Catalog = lazy(async () => ({ default: (await import('./catalog')).Catalog }));
const Budget = lazy(() => import('./Budget').then((m) => ({ default: m.Budget })));
const Total = lazy(() => import('./Budget').then((m) => ({ default: m.BudgetTotal })));
const ui = useTransientStore.getState;
function add(
  input: Omit<Furniture, 'id' | 'position' | 'rotationDeg' | 'levelId' | 'mount' | 'elevationMm'>,
  position?: Point,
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
  const { x, y } =
    position ??
    (input.product
      ? viewCenter
      : box
        ? { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
        : viewCenter);
  const result = addFurniture({
    ...input,
    levelId,
    mount: getParametricGenerator(input.categoryId)?.mount ?? 'floor',
    elevationMm: 0,
    rotationDeg: 0,
    position: { x: Math.round(x), y: Math.round(y) },
  });
  if (result.ok) ui().setTool('select');
  report(result);
  return result.ok;
}
const dimensions = (item: Pick<Furniture, 'widthMm' | 'depthMm' | 'heightMm'>) =>
  [item.widthMm, item.depthMm, item.heightMm]
    .map((n) => mmToCm(n).toLocaleString('uk-UA'))
    .join('×') + ' см';

function Library() {
  const [drawer, show] = useState<'catalog' | 'library'>();
  const [bounds, filter] = useState<CatalogBounds>();
  const [surface, rememberSurface] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const library = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  function close() {
    show(undefined);
    (drawer === 'catalog' ? trigger : library).current?.focus();
  }
  useEffect(() => {
    function open(e?: Event) {
      const limit =
        e instanceof CustomEvent ? (e as CustomEvent<CatalogBounds | undefined>).detail : undefined;
      filter(limit);
      rememberSurface(ui().selection.length === 1 ? ui().selection[0] : undefined);
      if (!limit) activateMode('furnish');
      show('catalog');
    }
    function key(e: KeyboardEvent) {
      if (matchKey(e) === 'catalog') {
        e.preventDefault();
        open();
      }
    }
    window.addEventListener('keydown', key);
    window.addEventListener('open-catalog', open);
    const stop = useTransientStore.subscribe((current, last) => {
      if (
        current.mode !== last.mode ||
        current.tool !== last.tool ||
        current.activeLevelId !== last.activeLevelId
      )
        show(undefined);
    });
    return () => {
      stop();
      window.removeEventListener('keydown', key);
      window.removeEventListener('open-catalog', open);
    };
  }, []);
  useEffect(() => {
    if (!drawer) return;
    panel.current?.focus();
    function outside(e: PointerEvent) {
      if (e.target instanceof Element && !e.target.closest('.library,.library-tools,dialog'))
        show(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      show(undefined);
      (drawer === 'catalog' ? trigger : library).current?.focus();
    }
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [drawer]);
  const expanded = drawer === 'library';
  const choices = (
    <div data-selection="" className={expanded ? 'presets' : 'quick-presets'}>
      {presets.map((p) => (
        <Button
          key={p.categoryId}
          aria-label={p.name}
          title={p.name + ' · ' + dimensions(p)}
          onClick={() => {
            add(p);
            if (expanded) close();
          }}
        >
          {expanded ? (
            <>
              <FurnitureArt kind={p.categoryId} />
              <strong>{p.name}</strong>
              <small>{dimensions(p)}</small>
            </>
          ) : (
            <Icon name={p.categoryId as IconName} />
          )}
        </Button>
      ))}
    </div>
  );
  return (
    <>
      <div className="tools library-tools">
        <Button
          ref={library}
          icon="furniture"
          title="Бібліотека"
          aria-label="Бібліотека"
          aria-expanded={expanded}
          aria-pressed={expanded}
          onClick={() => show(expanded ? undefined : 'library')}
        />
        <Button
          ref={trigger}
          icon="catalog"
          title="Каталог (C)"
          aria-label="Каталог"
          aria-keyshortcuts="C"
          aria-expanded={drawer === 'catalog'}
          aria-pressed={drawer === 'catalog'}
          onClick={() => (drawer === 'catalog' ? close() : openCatalog())}
        />
      </div>
      {!expanded && choices}
      {drawer && (
        <section ref={panel} tabIndex={-1} className="panel library" aria-label="Меблі">
          <div className="pair">
            <h2>{expanded ? 'Бібліотека' : 'Каталог'}</h2>
            <Button icon="close" aria-label="Закрити панель меблів" onClick={close} />
          </div>
          {expanded ? (
            choices
          ) : (
            <Suspense fallback="Відкриваю каталог…">
              <Catalog
                bounds={bounds}
                surface={surface}
                add={(input, point) => {
                  if (add(input, point)) close();
                }}
              />
            </Suspense>
          )}
        </section>
      )}
    </>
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
  const selected = useTransientStore((s) => s.selection.includes(id));
  const warning = useDocumentStore((s) => {
    const w = selectWarnings(s.doc);
    return w.collisions.has(id) ? 'Перетин' : w.outside.has(id) ? 'Поза кімнатою' : '';
  });
  return (
    <Button
      className="object"
      icon={room ? 'room' : 'cube'}
      aria-pressed={selected}
      onClick={(e) => {
        if (e.shiftKey) ui().toggleSelect(id);
        else ui().select([id]);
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

const Recognition = lazy(() => import('./Recognition').then((m) => ({ default: m.Recognition })));

function Objects() {
  const [target, recognize] = useState<Underlay>();
  const calibrating = useTransientStore((s) => s.tool === 'calibrate');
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
  const underlays = useDocumentStore((s) => s.doc.underlays);
  const images = Object.values(underlays).filter((u) => u.levelId === level);
  const items = Object.values(furniture).filter((f) => !level || f.levelId === level);
  return (
    <Panel title="Об’єкти на плані" icon="list">
      {!images.length && !rows.length && !items.length ? (
        <p className="hint">Тут з’являться кімнати й меблі.</p>
      ) : (
        <div data-selection="">
          {rows}
          <ZoneRows />
          {images.map((u) => (
            <div key={u.id}>
              <ObjectRow
                id={u.id}
                name={'Підкладка · ' + u.name}
                size={u.widthPx + '×' + u.heightPx + ' пкс'}
              />
              <Button disabled={calibrating} onClick={() => recognize(u)} title={u.name}>
                Розпізнати план
              </Button>
              {target === u && (
                <Suspense fallback={<span>Завантаження…</span>}>
                  <Recognition image={u} close={() => recognize(undefined)} />
                </Suspense>
              )}
            </div>
          ))}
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

function Properties() {
  const selection = useTransientStore((s) => s.selection);
  const id = selection.length === 1 ? selection[0] : undefined;
  const key = useDocumentStore((s) => [s.epoch, s.doc.id, id].join(':'));
  const wall = useDocumentStore((s) => !!id && !!s.doc.walls[id]);
  const opening = useDocumentStore((s) => !!id && !!s.doc.openings[id]);
  const item = useDocumentStore((s) => (id ? s.doc.furniture[id] : undefined));
  const room = useDocumentStore((s) => (id ? s.doc.rooms[id] : undefined));
  const image = useDocumentStore((s) => !!id && !!s.doc.underlays[id]);
  const zone = useDocumentStore((s) => !!id && !!s.doc.ceilingZones[id]);
  return (
    <Panel title="Властивості" icon="edit">
      {selection.length > 1 ? (
        <MultiInspector ids={selection} key={key + JSON.stringify(selection)} />
      ) : image && id ? (
        <UnderlayInspector key={key} id={id} />
      ) : wall && id ? (
        <WallInspector key={key} id={id} />
      ) : opening && id ? (
        <OpeningInspector key={key} id={id} />
      ) : item ? (
        <FurnitureEditor key={key} item={item} />
      ) : room ? (
        <RoomInspector key={key} id={room.id} />
      ) : zone && id ? (
        <ZoneInspector key={key} id={id} />
      ) : selection.length ? (
        <p className="hint">Вибрано об’єктів — {selection.length}</p>
      ) : (
        <ProjectInspector key={key} />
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
        <Objects />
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
