import type { Opening } from '@/domain';
import { wallAxis } from '@/geometry';
import { getDocument } from '@/state';
import { Group, Line, Rect } from './konva';
import { worldToScreen, type Viewport } from './viewport';
import { palette as c } from './palette';
export function SymbolOnPlan({
  o,
  v,
  color,
  preview = false,
}: {
  o: Opening;
  v: Viewport;
  color: string;
  preview?: boolean;
}) {
  const doc = getDocument(),
    wall = doc.walls[o.wallId];
  if (!wall) return null;
  const [a, b] = wallAxis(doc, wall.id);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const p = worldToScreen(v, {
    x: a.x + o.offsetMm * Math.cos(angle),
    y: a.y + o.offsetMm * Math.sin(angle),
  });
  const w = o.widthMm * v.scale,
    h = (wall.thicknessMm * v.scale) / 2;
  const door = o.door,
    side = door?.opensTo === 'neg' ? -1 : 1;
  const stroke = { stroke: color, strokeWidth: 1.5, listening: false, perfectDrawEnabled: false };
  function swing(start: boolean, width: number) {
    const hinge = start ? 0 : w,
      sign = start ? 1 : -1;
    const arc = Array.from({ length: 25 }, (_, i) => [
      hinge + sign * width * Math.cos((i * Math.PI) / 48),
      side * (h + width * Math.sin((i * Math.PI) / 48)),
    ]).flat();
    return (
      <>
        <Line {...stroke} points={[hinge, side * h, hinge, side * (h + width)]} />
        <Line {...stroke} strokeWidth={1} points={arc} />
      </>
    );
  }
  return (
    <Group
      {...p}
      rotation={(angle * 180) / Math.PI}
      listening={!preview}
      opacity={preview ? 0.76 : 1}
    >
      <Rect
        name="opening"
        id={o.id}
        width={w}
        y={-h - 1}
        height={2 * h + 2}
        fill={preview ? color : c.white}
        perfectDrawEnabled={false}
      />
      <Line {...stroke} points={[0, -h, 0, h]} />
      <Line {...stroke} points={[w, -h, w, h]} />
      {door?.leaf === 'single' && swing(door.hinge === 'start', w)}
      {door?.leaf === 'double' && (
        <>
          {swing(true, w / 2)}
          {swing(false, w / 2)}
        </>
      )}
      {door?.leaf === 'pocket' && <Line {...stroke} points={[0, 0, w, 0]} dash={[5, 3]} />}
      {door?.leaf === 'sliding' && (
        <>
          <Line {...stroke} points={[0, -2, w * 0.6, -2]} />
          <Line {...stroke} points={[w * 0.4, 2, w, 2]} />
          <Line {...stroke} points={[w * 0.25, 8, w * 0.75, 8, w * 0.75 - 5, 4]} />
        </>
      )}
      {o.window && (
        <>
          {[-0.7, 0, 0.7, 1.3].map((d) => (
            <Line key={d} {...stroke} strokeWidth={1} points={[0, d * h, w, d * h]} />
          ))}
          {Array.from(
            { length: o.window.sections - 1 },
            (_, i) => ((i + 1) * w) / (o.window?.sections ?? 1),
          ).map((x) => (
            <Line key={x} {...stroke} points={[x, -h, x, h]} />
          ))}
        </>
      )}
    </Group>
  );
}
