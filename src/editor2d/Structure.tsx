import { memo, useMemo } from 'react';
import { distanceMm, formatAreaM2, formatLengthM, type Point } from '@/domain';
import { isSimplePolygon, polygonAreaMm2, roomFloorPolygon, wallFootprints } from '@/geometry';
import { useDocumentStore, useTransientStore } from '@/state';
import { Layer, Line, Rect, Text } from './konva';
import { screenPoints } from './LineTool';
import { palette as c } from './palette';
import { worldToScreen, type Viewport } from './viewport';

type View = { v: Viewport; levelId: string };
const ui = useTransientStore.getState;
const shape = { perfectDrawEnabled: false };
const label = { ...shape, listening: false, fontFamily: 'system-ui', align: 'center' as const };

function labelPosition(points: Point[]) {
  const ys = points.map((p) => p.y);
  const min = Math.min(...ys),
    max = Math.max(...ys);
  let best = { x: 0, y: 0, width: 0 };
  for (const fraction of [0.35, 0.5, 0.65, 0.2, 0.8]) {
    const y = min + fraction * (max - min);
    const xs = points
      .flatMap((p, index) => {
        const q = points[(index + 1) % points.length];
        return q && p.y > y !== q.y > y ? [p.x + ((y - p.y) * (q.x - p.x)) / (q.y - p.y)] : [];
      })
      .sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = xs[i] ?? 0,
        b = xs[i + 1] ?? a;
      if (b - a > best.width) best = { x: (a + b) / 2, y, width: b - a };
    }
  }
  return best;
}

const RoomFloor = memo(function RoomFloor({
  v,
  id,
  points,
  area,
  name,
  heightMm,
}: {
  v: Viewport;
  id: string;
  points: Point[];
  area: number;
  name: string;
  heightMm?: number;
}) {
  const selected = useTransientStore((s) => s.selection.includes(id));
  const ceiling = useTransientStore((s) => s.mode === 'ceiling');
  const screen = points.map((point) => worldToScreen(v, point));
  const p = labelPosition(screen);
  return (
    <>
      <Line
        {...shape}
        closed
        name="room"
        id={id}
        points={screen.flatMap(({ x, y }) => [x, y])}
        fill={selected ? c.selected : c.floor}
      />
      {p.width > 48 && (
        <>
          <Text
            {...label}
            x={p.x - p.width / 2}
            y={p.y - 17}
            width={p.width}
            fontStyle="bold"
            fontSize={14}
            fill={c.text}
            wrap="none"
            ellipsis
            text={name}
          />
          <Text
            {...label}
            x={p.x - p.width / 2}
            y={p.y + 2}
            width={p.width}
            fontSize={12}
            fill={c.secondary}
            wrap="none"
            ellipsis
            text={formatAreaM2(area)}
          />
          {ceiling && heightMm !== undefined && (
            <Text
              {...label}
              x={p.x - p.width / 2}
              y={p.y + 18}
              width={p.width}
              fontSize={12}
              fill={c.secondary}
              text={`Стеля ${formatLengthM(heightMm)}`}
            />
          )}
        </>
      )}
    </>
  );
});

const WallFace = memo(function WallFace({
  v,
  id,
  points,
  ghost,
}: {
  v: Viewport;
  id: string;
  points: Point[];
  ghost?: boolean;
}) {
  const selected = useTransientStore((s) => s.selection.includes(id));
  const hover = useTransientStore((s) => s.tool === 'select' && s.hoverId === id);
  const ceiling = useTransientStore((s) => s.mode === 'ceiling');
  return (
    <Line
      {...shape}
      closed
      name="wall"
      id={id}
      points={screenPoints(v, points)}
      fill={selected || hover ? c.accent : c.wall}
      listening={!ghost && !ceiling}
      onPointerEnter={() => ui().setHover(id)}
      onPointerLeave={() => ui().setHover(null)}
    />
  );
});

export const Structure = memo(function Structure({
  v,
  levelId,
  gaps,
  symbols,
}: View & {
  gaps?: React.ReactNode;
  symbols?: React.ReactNode;
}) {
  const nodes = useDocumentStore((s) => s.doc.nodes);
  const walls = useDocumentStore((s) => s.doc.walls);
  const levels = useDocumentStore((s) => s.doc.levels);
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const display = useTransientStore((s) => s.levelDisplay);
  const { active, ghost, floors } = useMemo(() => {
    const doc = { ...useDocumentStore.getState().doc, nodes, walls, rooms, levels };
    const order = levels[levelId]?.order ?? 0;
    const below = Object.values(levels)
      .filter((l) => l.order < order)
      .sort((a, b) => b.order - a.order)[0];
    const ghosts =
      display === 'all'
        ? Object.keys(levels).filter((id) => id !== levelId)
        : display === 'ghost-below' && below
          ? [below.id]
          : [];
    return {
      active: Object.entries(wallFootprints(doc, levelId)),
      ghost: ghosts.flatMap((id) => Object.entries(wallFootprints(doc, id))),
      floors: Object.values(rooms)
        .filter((r) => r.levelId === levelId)
        .map((room) => {
          const points = roomFloorPolygon(doc, room.id);
          return { room, points, area: isSimplePolygon(points) ? polygonAreaMm2(points) : 0 };
        }),
    };
  }, [levels, levelId, nodes, rooms, walls, display]);
  return (
    <>
      <Layer>
        {floors.map(({ room, points, area }) => (
          <RoomFloor
            key={room.id}
            v={v}
            id={room.id}
            points={points}
            area={area}
            name={room.name}
            heightMm={room.ceilingHeightMm ?? levels[levelId]?.heightMm}
          />
        ))}
      </Layer>
      {ghost.length > 0 && (
        <Layer opacity={0.25} listening={false}>
          {ghost.map(([id, points]) => (
            <WallFace key={id} v={v} id={id} points={points} ghost />
          ))}
        </Layer>
      )}
      <Layer>
        {active.map(([id, points]) => (
          <WallFace key={id} v={v} id={id} points={points} />
        ))}
        {Object.values(walls)
          .filter((w) => w.levelId === levelId && w.kind === 'separator')
          .map((w) => {
            const a = nodes[w.startNodeId]?.position,
              b = nodes[w.endNodeId]?.position;
            return (
              a &&
              b && (
                <Line
                  {...shape}
                  key={w.id}
                  name="wall"
                  id={w.id}
                  points={screenPoints(v, [a, b])}
                  stroke={c.secondary}
                  strokeWidth={1}
                  hitStrokeWidth={8}
                  dash={[5, 4]}
                />
              )
            );
          })}
        {gaps}
        {symbols}
      </Layer>
    </>
  );
});

export function WallHandles({ v, levelId }: View) {
  const id = useTransientStore((s) =>
    s.tool === 'select' && s.mode !== 'ceiling' && s.selection.length === 1
      ? s.selection[0]
      : undefined,
  );
  const wall = useDocumentStore((s) => (id ? s.doc.walls[id] : undefined));
  const start = useDocumentStore((s) => wall && s.doc.nodes[wall.startNodeId]);
  const end = useDocumentStore((s) => wall && s.doc.nodes[wall.endNodeId]);
  if (!wall || !start || !end || wall.levelId !== levelId) return null;
  const a = worldToScreen(v, start.position),
    b = worldToScreen(v, end.position);
  return (
    <>
      <Text
        {...label}
        name="wall-length"
        id={wall.id}
        listening
        x={(a.x + b.x) / 2 - 35}
        y={(a.y + b.y) / 2 - Math.max(19, (wall.thicknessMm * v.scale) / 2 + 17)}
        width={70}
        fill={c.accent}
        fontSize={13}
        fontStyle="bold"
        text={formatLengthM(distanceMm(start.position, end.position))}
      />
      {[start, end].map((node) => (
        <Rect
          {...shape}
          key={node.id}
          name="wall-node"
          id={node.id}
          {...worldToScreen(v, node.position)}
          offsetX={5}
          offsetY={5}
          width={10}
          height={10}
          stroke={c.accent}
          strokeWidth={2}
          fill={c.white}
        />
      ))}
    </>
  );
}
