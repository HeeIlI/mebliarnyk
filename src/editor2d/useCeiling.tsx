import { useRef, useState } from 'react';
import { distanceMm, MAX_ZONE_NODES, type Point } from '@/domain';
import { insidePolygon, roomAt, roomCeilingHeightMm, snapToGrid } from '@/geometry';
import {
  addCeilingZone,
  addFurniture,
  addLevel,
  getDocument,
  updateRoom,
  useDocumentStore,
  useTransientStore,
  type CommandResult,
} from '@/state';
import { Group, Line, Rect, Shape, Text } from './konva';
import { report, type CanvasPointer } from './useArrangement';
import { worldToScreen, type Viewport } from './viewport';

type Copy = 'none' | 'outline' | 'walls';
type Light = 'lamp-chandelier' | 'lamp-spot' | 'lamp-track';
const lights: Record<Light, { name: string; widthMm: number; depthMm: number; heightMm: number }> =
  {
    'lamp-chandelier': { name: 'Люстра', widthMm: 500, depthMm: 500, heightMm: 300 },
    'lamp-spot': { name: 'Спот', widthMm: 100, depthMm: 100, heightMm: 60 },
    'lamp-track': { name: 'Трек', widthMm: 800, depthMm: 80, heightMm: 100 },
  };
const HATCH_PX = 8;
const ink = '#7342a2';
const ui = useTransientStore.getState;
const rectangle = (a: Point, b: Point) => [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];

export function useCeiling(v: Viewport, levelId: string) {
  const mode = useTransientStore((s) => s.mode);
  const selection = useTransientStore((s) => s.selection);
  const tool = useTransientStore((s) => s.tool);
  const display = useTransientStore((s) => s.levelDisplay);
  const levels = useDocumentStore((s) => s.doc.levels);
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  const zones = useDocumentStore((s) => s.doc.ceilingZones);
  const furniture = useDocumentStore((s) => s.doc.furniture);
  const [copy, setCopy] = useState<Copy>('none');
  const [drop, setDrop] = useState(150);
  const [light, setLight] = useState<Light>();
  const [zonesMode, setZonesMode] = useState<'rect' | 'polygon'>('rect');
  const [preview, setPreview] = useState<Point[]>([]);
  const [inspector, setInspector] = useState<string>();
  const start = useRef<Point | null>(null);
  const [contour, setContour] = useState<Point[]>([]);
  const inCeiling = mode === 'ceiling';
  const inspectRoom = inspector ? rooms[inspector] : undefined;
  const levelRooms = Object.values(rooms).filter((room) => room.levelId === levelId);
  const setTool = ui().setTool;
  const toPoints = (points: readonly Point[]) =>
    points.flatMap((p) => {
      const screen = worldToScreen(v, p);
      return [screen.x, screen.y];
    });

  function cancel() {
    start.current = null;
    setContour([]);
    setPreview([]);
  }
  function finish(points: Point[]) {
    const doc = getDocument();
    const roomId = points.map((point) => roomAt(doc, levelId, point)).find(Boolean);
    let result: CommandResult = { ok: false, reason: 'outsideRoom' };
    if (roomId) result = addCeilingZone({ roomId, points, dropMm: drop, lightStrip: false });
    else {
      for (const room of levelRooms) {
        result = addCeilingZone({ roomId: room.id, points, dropMm: drop, lightStrip: false });
        if (result.ok || result.reason !== 'outsideRoom') break;
      }
    }
    cancel();
    report(result);
  }

  function pointerPoint(p: CanvasPointer) {
    return snapToGrid(p.point, p.event.altKey ? 1 : undefined);
  }

  function down(p: CanvasPointer) {
    if (!inCeiling || p.event.button !== 0) return false;
    const point = pointerPoint(p);
    if (light && tool === 'select') {
      const roomId = roomAt(getDocument(), levelId, point);
      if (!roomId) {
        report({ ok: false, reason: 'outsideRoom' });
        return true;
      }
      const doc = getDocument();
      const dropMm = Object.values(zones).reduce(
        (drop, zone) =>
          zone.roomId === roomId && insidePolygon(zone.points, point)
            ? Math.max(drop, zone.dropMm)
            : drop,
        0,
      );
      const ceiling = roomCeilingHeightMm(doc, roomId) - dropMm;
      const fixture = lights[light];
      if (ceiling < fixture.heightMm) {
        report({ ok: false, reason: 'invalid' });
        return true;
      }
      report(
        addFurniture({
          ...fixture,
          categoryId: light,
          levelId,
          position: point,
          rotationDeg: 0,
          mount: 'ceiling',
          elevationMm: ceiling - fixture.heightMm,
        }),
      );
      return true;
    }
    if (tool !== 'ceiling-zone') return false;
    if (zonesMode === 'rect') {
      start.current = point;
      return true;
    }
    const first = contour[0];
    if (first && contour.length >= 3 && distanceMm(point, first) * v.scale <= 10) {
      finish(contour);
      return true;
    }
    const last = contour.at(-1);
    if (last && distanceMm(last, point) === 0) return true;
    if (contour.length === MAX_ZONE_NODES) {
      report({ ok: false, reason: 'limit' });
      return true;
    }
    const next = [...contour, point];
    setContour(next);
    setPreview(next);
    return true;
  }
  function move(p: CanvasPointer) {
    if (!inCeiling || tool !== 'ceiling-zone') return false;
    if (start.current) setPreview(rectangle(start.current, pointerPoint(p)));
    else if (contour.length) setPreview([...contour, pointerPoint(p)]);
    return true;
  }
  function up(p: CanvasPointer) {
    if (!inCeiling || tool !== 'ceiling-zone') return false;
    const a = start.current;
    if (a) {
      const b = pointerPoint(p);
      if (a.x === b.x || a.y === b.y) cancel();
      else finish(rectangle(a, b));
    }
    return true;
  }

  function changeLevel(id: string) {
    cancel();
    setLight(undefined);
    setInspector(undefined);
    ui().setActiveLevelId(id);
  }

  const overlays = inCeiling ? (
    <>
      {levelRooms.map((room) => {
        const points = room.nodeIds.flatMap((id) => (nodes[id] ? [nodes[id].position] : []));
        if (!points.length) return null;
        const x = points.reduce((sum, p) => sum + p.x / points.length, 0);
        const y = points.reduce((sum, p) => sum + p.y / points.length, 0);
        const label = worldToScreen(v, { x, y });
        return (
          <Text
            key={room.id}
            x={label.x - 20}
            y={label.y - 22}
            fill={ink}
            text={(room.ceilingHeightMm ?? levels[levelId]?.heightMm ?? 0) + ' мм'}
            onDblClick={() => setInspector(room.id)}
          />
        );
      })}
      {Object.values(zones)
        .filter((zone) => rooms[zone.roomId]?.levelId === levelId)
        .map((zone) => {
          const first = zone.points[0];
          const anchor = first && worldToScreen(v, first);
          return (
            <Group key={zone.id}>
              <Line
                points={toPoints(zone.points)}
                closed
                stroke={ink}
                dash={[5, 3]}
                fill="#7342a226"
                listening={false}
              />
              <Shape
                listening={false}
                perfectDrawEnabled={false}
                sceneFunc={(ctx) => {
                  const points = zone.points.map((p) => worldToScreen(v, p));
                  if (!anchor) return;
                  ctx.save();
                  ctx.beginPath();
                  ctx.moveTo(anchor.x, anchor.y);
                  for (const q of points) ctx.lineTo(q.x, q.y);
                  ctx.closePath();
                  ctx.clip();
                  ctx.beginPath();
                  const width = ctx.canvas.width,
                    height = ctx.canvas.height;
                  for (let x = -height; x < width; x += HATCH_PX) {
                    ctx.moveTo(x, 0);
                    ctx.lineTo(x + height, height);
                  }
                  ctx.setAttr('strokeStyle', '#7342a24d');
                  ctx.setAttr('lineWidth', 1);
                  ctx.stroke();
                  ctx.restore();
                }}
              />
              {anchor && (
                <Text
                  x={anchor.x + 5}
                  y={anchor.y + 5}
                  fill={ink}
                  text={'−' + zone.dropMm + ' мм'}
                  listening={false}
                />
              )}
            </Group>
          );
        })}
      {Object.values(furniture)
        .filter((f) => f.levelId === levelId && f.mount === 'ceiling' && !f.hidden)
        .map((f) => {
          const p = worldToScreen(v, f.position);
          return (
            <Shape
              key={f.id}
              x={p.x}
              y={p.y}
              rotation={f.rotationDeg}
              stroke={selection.includes(f.id) ? '#148873' : ink}
              strokeWidth={2}
              id={f.id}
              name="item"
              listening={tool === 'select' && !light && !f.locked}
              onPointerEnter={() => ui().setHover(f.id)}
              onPointerLeave={() => ui().setHover(null)}
              hitFunc={(context, shape) => {
                context.beginPath();
                context.rect(-15, -9, 30, 18);
                context.fillStrokeShape(shape);
              }}
              sceneFunc={(context, shape) => {
                context.beginPath();
                if (f.categoryId === 'lamp-track') {
                  context.moveTo(-14, 0);
                  context.lineTo(14, 0);
                } else {
                  context.arc(
                    0,
                    0,
                    f.categoryId === 'lamp-chandelier' ? 8 : 5,
                    0,
                    Math.PI * 2,
                    false,
                  );
                  if (f.categoryId === 'lamp-chandelier') {
                    context.moveTo(-5, 0);
                    context.lineTo(5, 0);
                    context.moveTo(0, -5);
                    context.lineTo(0, 5);
                  }
                }
                context.fillStrokeShape(shape);
              }}
            />
          );
        })}
      {preview.length > 1 && (
        <Line
          points={toPoints(preview)}
          stroke={ink}
          dash={[3, 3]}
          closed={zonesMode === 'rect'}
          listening={false}
        />
      )}
      {preview[0] && zonesMode === 'polygon' && (
        <Rect
          {...worldToScreen(v, preview[0])}
          offsetX={3}
          offsetY={3}
          width={6}
          height={6}
          fill={ink}
          listening={false}
        />
      )}
    </>
  ) : null;

  const controls = (
    <>
      <select
        aria-label="Активний поверх"
        value={levelId}
        onChange={(e) => changeLevel(e.target.value)}
      >
        {Object.values(levels)
          .sort((a, b) => a.order - b.order)
          .map((level) => (
            <option value={level.id} key={level.id}>
              {level.name}
            </option>
          ))}
      </select>
      <select
        aria-label="Копіювати на новий поверх"
        value={copy}
        onChange={(e) => setCopy(e.target.value as Copy)}
      >
        <option value="none">Порожній поверх</option>
        <option value="outline">Зовнішній контур</option>
        <option value="walls">Усі стіни</option>
      </select>
      <button
        onClick={() => {
          const result = addLevel({ copyFrom: levelId || undefined, copy });
          if (result.ok) changeLevel(result.id);
          else report(result);
        }}
      >
        Додати поверх
      </button>
      <label>
        <input
          type="checkbox"
          checked={display === 'ghost-below'}
          onChange={(e) => ui().setLevelDisplay(e.target.checked ? 'ghost-below' : 'active')}
        />{' '}
        Нижній поверх
      </label>
      <button
        aria-pressed={inCeiling}
        onClick={() => {
          cancel();
          setLight(undefined);
          ui().setMode(inCeiling ? 'build' : 'ceiling');
        }}
      >
        План стелі
      </button>
      {inCeiling && (
        <>
          <button
            aria-pressed={tool === 'ceiling-zone' && zonesMode === 'rect'}
            onClick={() => {
              cancel();
              setLight(undefined);
              setZonesMode('rect');
              setTool('ceiling-zone');
            }}
          >
            Короб
          </button>
          <button
            aria-pressed={tool === 'ceiling-zone' && zonesMode === 'polygon'}
            onClick={() => {
              cancel();
              setLight(undefined);
              setZonesMode('polygon');
              setTool('ceiling-zone');
            }}
          >
            Полігон стелі
          </button>
          {tool === 'ceiling-zone' && (
            <>
              <label>
                Опускання, мм{' '}
                <input
                  type="number"
                  min={1}
                  max={1500}
                  value={drop}
                  onChange={(e) => setDrop(e.target.valueAsNumber || 1)}
                />
              </label>
              {zonesMode === 'polygon' && (
                <button disabled={contour.length < 3} onClick={() => finish(contour)}>
                  Завершити полігон
                </button>
              )}
            </>
          )}
          <select
            aria-label="Світильник"
            value={light ?? ''}
            onChange={(e) => {
              cancel();
              setTool('select');
              setLight(e.target.value ? (e.target.value as Light) : undefined);
            }}
          >
            <option value="">Вибрати світильник</option>
            {Object.entries(lights).map(([id, f]) => (
              <option key={id} value={id}>
                {f.name}
              </option>
            ))}
          </select>
          {inspectRoom?.levelId === levelId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const height = Number(new FormData(e.currentTarget).get('height'));
                const result = updateRoom(inspectRoom.id, { ceilingHeightMm: height });
                report(result);
                if (result.ok) setInspector(undefined);
              }}
            >
              <label>
                Висота стелі, мм{' '}
                <input
                  name="height"
                  type="number"
                  min={1}
                  required
                  defaultValue={inspectRoom.ceilingHeightMm ?? levels[levelId]?.heightMm}
                />
              </label>
              <button>Зберегти висоту</button>
              <button type="button" onClick={() => setInspector(undefined)}>
                Закрити
              </button>
            </form>
          )}
        </>
      )}
    </>
  );
  return { down, move, up, cancel, controls, overlays };
}
