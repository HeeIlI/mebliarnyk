import { memo, useLayoutEffect, useRef } from 'react';
import type Konva from 'konva';
import { formatAreaM2, formatLengthM } from '@/domain';
import {
  normalizeDeg,
  polygonAreaMm2,
  roomBounds,
  roomInnerPolygon,
  selectWarnings,
  snapAngle,
} from '@/geometry';
import { commandMessages, updateFurniture, useDocumentStore, useTransientStore } from '@/state';
import { Layer, Line, Rect, Shape, Text, Transformer } from './konva';
import { drawFurniture, drawGrid } from './draw';
import { palette as c } from './palette';
import { px, worldToScreen, type normalizeRect, type Size, type Viewport } from './viewport';

type View = { v: Viewport };
type Entity = View & { id: string };
const ui = useTransientStore.getState;
const shape = { perfectDrawEnabled: false };
const label = {
  ...shape,
  listening: false,
  fontFamily: 'system-ui',
  fontSize: 12,
  fill: c.text,
  align: 'center',
  ellipsis: true,
  wrap: 'none',
};

// Konva keeps a separate bitmap per layer. The grid is untouched on selection and commits.
export const Grid = memo(function Grid({ v, size }: View & { size: Size }) {
  return (
    <Layer listening={false}>
      <Shape {...shape} {...size} sceneFunc={(ctx) => drawGrid(ctx, v, size)} />
    </Layer>
  );
});

function Dimensions({ v, rect }: { v: Viewport; rect: ReturnType<typeof normalizeRect> }) {
  const { x, y } = worldToScreen(v, rect);
  const w = px(v, rect.widthMm),
    h = px(v, rect.depthMm);
  return (
    <>
      <Text
        {...label}
        x={x + w / 2 - 50}
        y={y - 26}
        width={100}
        fill={c.accent}
        fontStyle="bold"
        text={formatLengthM(rect.widthMm)}
      />
      <Text
        {...label}
        x={x - 26}
        y={y + h / 2 + 50}
        width={100}
        rotation={-90}
        fill={c.accent}
        fontStyle="bold"
        text={formatLengthM(rect.depthMm)}
      />
    </>
  );
}
export function Preview({ v, rect }: { v: Viewport; rect: ReturnType<typeof normalizeRect> }) {
  return (
    <>
      <Rect
        {...shape}
        {...worldToScreen(v, rect)}
        width={px(v, rect.widthMm)}
        height={px(v, rect.depthMm)}
        fill={c.selected}
        stroke={c.accent}
        dash={[7, 4]}
        listening={false}
      />
      <Dimensions v={v} rect={rect} />
    </>
  );
}
const RoomFloor = memo(function RoomFloor({ v, id }: Entity) {
  const room = useDocumentStore((s) => s.doc.rooms[id]);
  const selected = useTransientStore((s) => s.selection[0] === id);
  if (!room) return null;
  const { doc } = useDocumentStore.getState();
  const { minX, minY, maxX, maxY } = roomBounds(doc, id);
  const rect = { x: minX, y: minY, widthMm: maxX - minX, depthMm: maxY - minY };
  const { x, y } = worldToScreen(v, rect),
    w = px(v, rect.widthMm),
    h = px(v, rect.depthMm);
  return (
    <>
      <Rect
        {...shape}
        name="room"
        id={id}
        x={x}
        y={y}
        width={w}
        height={h}
        fill={selected ? c.selected : c.floor}
      />
      {w > 45 && h > 44 && (
        <>
          <Text
            {...label}
            x={x + 4}
            y={y + Math.min(h / 2, 38) - 18}
            width={w - 8}
            fontStyle="bold"
            fontSize={14}
            text={room.name}
          />
          <Text
            {...label}
            x={x + 4}
            y={y + Math.min(h / 2, 38) + 3}
            width={w - 8}
            fill={c.secondary}
            text={formatAreaM2(polygonAreaMm2(roomInnerPolygon(doc, id)))}
          />
        </>
      )}
      {selected && <Dimensions v={v} rect={rect} />}
    </>
  );
});
export const Structure = memo(function Structure({ v }: View) {
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const walls = useDocumentStore((s) => s.doc.walls);
  const nodes = useDocumentStore((s) => s.doc.nodes);
  return (
    <>
      <Layer>
        {Object.keys(rooms).map((id) => (
          <RoomFloor v={v} key={id} id={id} />
        ))}
      </Layer>
      <Layer listening={false}>
        {Object.values(walls).map((wall) => {
          const a = nodes[wall.startNodeId]?.position,
            b = nodes[wall.endNodeId]?.position;
          if (!a || !b) return null;
          const start = worldToScreen(v, a),
            end = worldToScreen(v, b);
          return (
            <Line
              {...shape}
              key={wall.id}
              points={[start.x, start.y, end.x, end.y]}
              stroke={c.wall}
              strokeWidth={Math.max(1, px(v, wall.thicknessMm))}
              lineCap="square"
            />
          );
        })}
      </Layer>
    </>
  );
});

const Item = memo(function Item({ id, v }: Entity) {
  const item = useDocumentStore((s) => s.doc.furniture[id]);
  const selected = useTransientStore((s) => s.selection[0] === id);
  const collision = useDocumentStore((s) => selectWarnings(s.doc).collisions.has(id));
  const outside = useDocumentStore((s) => selectWarnings(s.doc).outside.has(id));
  if (!item) return null;
  const w = px(v, item.widthMm),
    h = px(v, item.depthMm);
  return (
    <Shape
      {...shape}
      id={id}
      name="item"
      {...worldToScreen(v, item.position)}
      rotation={item.rotationDeg}
      width={w}
      height={h}
      offsetX={w / 2}
      offsetY={h / 2}
      fill={c.fabric[item.kind]}
      sceneFunc={(ctx) => drawFurniture(ctx, item, w, h, selected, collision, outside)}
      hitFunc={(ctx, node) => {
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.fillStrokeShape(node);
      }}
      onPointerEnter={() => ui().setHover(id)}
      onPointerLeave={() => ui().setHover(null)}
    />
  );
});
export const FurnitureLayer = memo(function FurnitureLayer({ v }: View) {
  const items = useDocumentStore((s) => s.doc.furniture);
  return (
    <Layer>
      {Object.keys(items).map((id) => (
        <Item id={id} key={id} v={v} />
      ))}
    </Layer>
  );
});

const angles = Array.from({ length: 24 }, (_, i) => i * 15);
export function RotateHandle() {
  const id = useTransientStore((s) => s.selection[0]);
  const enabled = useTransientStore((s) => s.tool === 'select');
  const item = useDocumentStore((s) => (id ? s.doc.furniture[id] : undefined));
  const ref = useRef<Konva.Transformer>(null);
  const cancelled = useRef(false);
  useLayoutEffect(() => {
    const handle = ref.current;
    if (!enabled || !item || !handle) return;
    const node = handle
      .getStage()
      ?.findOne((n: Konva.Node) => n.name() === 'item' && n.id() === item.id);
    if (!node) return;
    handle.nodes([node]);
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && handle?.isTransforming()) {
        cancelled.current = true;
        handle.stopTransform();
      }
      if (e.key === 'Shift') handle?.rotationSnaps(e.type === 'keydown' ? [] : angles);
    }
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      cancelled.current = true;
      handle.stopTransform();
      handle.detach();
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, [enabled, item]);
  if (!enabled || !item) return null;
  return (
    <Transformer
      ref={ref}
      resizeEnabled={false}
      flipEnabled={false}
      shiftBehavior="none"
      anchorFill={c.white}
      anchorStroke={c.accent}
      anchorSize={12}
      anchorCornerRadius={6}
      anchorStrokeWidth={2}
      borderStroke={c.accent}
      rotateAnchorOffset={26}
      padding={3}
      rotationSnaps={angles}
      rotationSnapTolerance={8}
      onTransformStart={(e) => {
        cancelled.current = false;
        ref.current?.rotationSnaps(e.evt instanceof MouseEvent && e.evt.shiftKey ? [] : angles);
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const angle =
          e.evt instanceof MouseEvent && e.evt.shiftKey
            ? normalizeDeg(node.rotation())
            : snapAngle(node.rotation());
        node.rotation(item.rotationDeg);
        if (cancelled.current) return;
        const result = updateFurniture(item.id, { rotationDeg: angle });
        if (!result.ok) ui().notify(commandMessages[result.reason]);
      }}
    />
  );
}
