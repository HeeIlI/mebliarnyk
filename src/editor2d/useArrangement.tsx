import { useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { cmToMm, mmToCm, type Point, type Furniture } from '@/domain';
import { clearances, objectSnap, footprintAabb, snapToGrid, type Alignment } from '@/geometry';
import {
  getDocument,
  useTransientStore,
  useDocumentStore,
  alignSelection,
  distributeSelection,
  placeSelection,
  rotateSelection,
  commandMessages,
  type CommandResult,
} from '@/state';
import { Line, Rect, Text } from './konva';
import { worldToScreen, type Viewport } from './viewport';

export type CanvasPointer = {
  point: Point;
  screen: Point;
  event: PointerEvent;
  target?: Konva.Node;
};
type Drag = {
  roomId?: string;
  start: Point;
  items: { item: Furniture; node: Konva.Node }[];
  append: boolean;
  changed?: boolean;
};
const ui = useTransientStore.getState;
export function report(result: CommandResult) {
  if (!result.ok) ui().notify(commandMessages[result.reason]);
}
const modes: Record<Alignment, string> = {
  left: 'Ліворуч',
  hcenter: 'По центру X',
  right: 'Праворуч',
  top: 'Вгорі',
  vcenter: 'По центру Y',
  bottom: 'Внизу',
};
export function useArrangement(v: Viewport, levelId: string) {
  const selection = useTransientStore((s) => s.selection);
  const mode = useTransientStore((s) => s.mode);
  const furniture = useDocumentStore((s) => s.doc.furniture);
  const drag = useRef<Drag | null>(null);
  const [box, setBox] = useState<{ a: Point; b: Point }>();
  const [guides, setGuides] = useState<[Point, Point][]>([]);
  const [moving, setMoving] = useState<Furniture>();
  const [edit, setEdit] = useState<ReturnType<typeof clearances>[number]>();
  const selected = selection.filter((id) => furniture[id]?.levelId === levelId);
  const active = moving ?? (selected.length === 1 ? furniture[selected[0] ?? ''] : undefined);
  const eligible = (f: Furniture) =>
    f.levelId === levelId &&
    !f.hidden &&
    !f.locked &&
    (mode !== 'ceiling' || f.mount === 'ceiling');
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        (e.target instanceof Element &&
          e.target.closest('input,textarea,select,[contenteditable]')) ||
        document.querySelector('dialog[open]')
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') {
        e.preventDefault();
        ui().select(
          Object.values(furniture)
            .filter(
              (f) =>
                f.levelId === levelId &&
                !f.hidden &&
                !f.locked &&
                (mode !== 'ceiling' || f.mount === 'ceiling'),
            )
            .map((f) => f.id),
        );
      }
      if (e.code === 'KeyR' && ui().selection.length > 1 && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        report(rotateSelection(15));
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [furniture, levelId, mode]);
  function cancel() {
    for (const { node, item } of drag.current?.items ?? []) {
      node.position(worldToScreen(v, item.position));
      node.rotation(item.rotationDeg);
    }
    drag.current = null;
    setBox(undefined);
    setMoving(undefined);
    setGuides([]);
  }
  function down({ point, event, target }: CanvasPointer) {
    if (ui().tool !== 'select' || event.button !== 0 || !target) return false;
    if (target.name() === 'clearance') return true;
    const item = target.name() === 'item' ? furniture[target.id()] : undefined;
    if (!item && target !== target.getStage() && target.name() !== 'room') return false;
    if (item && !eligible(item)) {
      if (item.locked) {
        if (event.shiftKey) ui().toggleSelect(item.id);
        else ui().select([item.id]);
      }
      return true;
    }
    if (item && event.shiftKey) {
      ui().toggleSelect(item.id);
      return true;
    }
    const ids = item ? (selection.includes(item.id) ? selection : [item.id]) : [];
    if (item) ui().select(ids);
    const stage = target.getStage();
    const items = ids.flatMap((id) => {
      const f = furniture[id],
        node = stage?.findOne((n: Konva.Node) => n.name() === 'item' && n.id() === id);
      return f && eligible(f) && node ? [{ item: f, node }] : [];
    });
    drag.current = {
      start: point,
      items,
      append: event.shiftKey,
      roomId: target.name() === 'room' ? target.id() : undefined,
    };
    return true;
  }
  function update({ point, event }: CanvasPointer, finish: boolean) {
    const d = drag.current;
    if (!d) return false;
    const dx = point.x - d.start.x,
      dy = point.y - d.start.y;
    if (Math.hypot(dx, dy) * v.scale > 3) d.changed = true;
    if (!d.items.length) {
      if (finish && !d.changed && d.roomId) {
        if (d.append) ui().toggleSelect(d.roomId);
        else ui().select([d.roomId]);
        cancel();
        return true;
      }
      if (!finish) setBox({ a: d.start, b: point });
      else {
        const left = Math.min(point.x, d.start.x),
          right = Math.max(point.x, d.start.x),
          top = Math.min(point.y, d.start.y),
          bottom = Math.max(point.y, d.start.y);
        const ids = Object.values(furniture)
          .filter((f) => {
            if (!eligible(f)) return false;
            const b = footprintAabb(f);
            return point.x >= d.start.x
              ? b.minX >= left && b.maxX <= right && b.minY >= top && b.maxY <= bottom
              : b.maxX >= left && b.minX <= right && b.maxY >= top && b.minY <= bottom;
          })
          .map((f) => f.id);
        ui().select([...(d.append ? selection : []), ...ids]);
        cancel();
      }
      return true;
    }
    if (!d.changed) {
      if (finish) cancel();
      return true;
    }
    const positions: Record<string, Point> = {},
      rotations: Record<string, number> = {};
    for (const { item, node } of d.items) {
      const raw = { x: item.position.x + dx, y: item.position.y + dy };
      let position = snapToGrid(raw, event.altKey || d.items.length > 1 ? 1 : undefined),
        rotationDeg = item.rotationDeg;
      if (!event.altKey && d.items.length === 1) {
        const hit = objectSnap(getDocument(), { ...item, position: raw }, 8 / v.scale);
        if (hit.guides.length) {
          position = hit.position;
          rotationDeg = hit.rotationDeg;
        }
        setGuides(hit.guides);
      }
      positions[item.id] = position;
      rotations[item.id] = rotationDeg;
      node.position(worldToScreen(v, position));
      node.rotation(rotationDeg);
      if (d.items.length === 1) setMoving({ ...item, position, rotationDeg });
    }
    if (finish) {
      const result = placeSelection(positions, rotations);
      if (result.ok) drag.current = null;
      cancel();
      report(result);
    }
    return true;
  }
  const a = box && worldToScreen(v, box.a),
    b = box && worldToScreen(v, box.b);
  const overlays = (
    <>
      {a && b && (
        <Rect
          x={a.x}
          y={a.y}
          width={b.x - a.x}
          height={b.y - a.y}
          stroke="#148873"
          fill="#14887322"
          listening={false}
        />
      )}
      {guides.map(([p, q], i) => {
        const u = worldToScreen(v, p),
          w = worldToScreen(v, q);
        return <Line key={i} points={[u.x, u.y, w.x, w.y]} stroke="#d53785" listening={false} />;
      })}
      {active &&
        clearances(getDocument(), active).map((c) => {
          const p = worldToScreen(v, c.from),
            q = worldToScreen(v, c.to);
          const key = c.axis + String(c.sign);
          return [
            <Line
              key={key}
              points={[p.x, p.y, q.x, q.y]}
              stroke="#b33476"
              dash={[4, 3]}
              listening={false}
            />,
            <Text
              key={key + 't'}
              name="clearance"
              x={(p.x + q.x) / 2 - 20}
              y={(p.y + q.y) / 2 - 13}
              text={mmToCm(c.gap) + ' см'}
              fill="#9d225e"
              onDblClick={() => setEdit(c)}
            />,
          ];
        })}
    </>
  );
  const controls = (
    <>
      {selected.length > 1 && (
        <>
          <select
            aria-label="Вирівняти"
            value=""
            onChange={(e) => report(alignSelection(e.target.value as Alignment))}
          >
            <option disabled value="">
              Вирівняти
            </option>
            {Object.entries(modes).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {selected.length > 2 &&
            (['x', 'y'] as const).map((axis) => (
              <button key={axis} onClick={() => report(distributeSelection(axis))}>
                Розподілити по {axis.toUpperCase()}
              </button>
            ))}
          <button onClick={() => report(rotateSelection(15))}>Повернути 15°</button>
        </>
      )}
      {active && edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const p = { ...active.position };
            p[edit.axis] +=
              edit.sign * (edit.gap - cmToMm(Number(new FormData(e.currentTarget).get('gap'))));
            report(placeSelection({ [active.id]: p }));
            setEdit(undefined);
          }}
        >
          <label>
            До стіни, см{' '}
            <input
              name="gap"
              required
              type="number"
              step="0.1"
              min="0"
              defaultValue={mmToCm(edit.gap)}
            />
          </label>
          <button>Задати</button>
        </form>
      )}
    </>
  );
  return {
    cancel,
    down,
    move: (p: CanvasPointer) => update(p, false),
    up: (p: CanvasPointer) => update(p, true),
    controls,
    overlays,
  };
}
