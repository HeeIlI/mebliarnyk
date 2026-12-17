import { useState } from 'react';
import { cmToMm, distanceMm, formatLengthM, type Point } from '@/domain';
import { normalizeDeg, snap } from '@/geometry';
import { drawWalls, getDocument, useTransientStore } from '@/state';
import { Line, Rect, Text } from './konva';
import { palette as c } from './palette';
import { px, worldToScreen, type Viewport } from './viewport';
import { report } from './canvasActions';

const CLOSE_RADIUS_PX = 8;
const degrees = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
export const screenPoints = (v: Viewport, points: readonly Point[]) =>
  points.flatMap((p) => {
    const { x, y } = worldToScreen(v, p);
    return [x, y];
  });

export function useLineTool(v: Viewport, levelId: string, thicknessMm: number, ruler: boolean) {
  const [points, setPoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point>();
  const [typed, setTyped] = useState('');
  const [guides, setGuides] = useState<[Point, Point][]>([]);
  const first = points[0];
  const last = points.at(-1);

  function cancel() {
    setPoints([]);
    setCursor(undefined);
    setTyped('');
    setGuides([]);
  }

  function finish(closed = false) {
    if (ruler) {
      cancel();
      return;
    }
    const result = drawWalls({ levelId, points, closed, thicknessMm });
    if (report(result)) cancel();
  }

  function getPoint(point: Point, event: PointerEvent) {
    const raw = point;
    if (
      !ruler &&
      !event.altKey &&
      first &&
      points.length >= 3 &&
      px(v, distanceMm(first, raw)) <= CLOSE_RADIUS_PX
    )
      return { point: first, guides: [] };
    return snap(
      { point, from: last, scale: v.scale, alt: event.altKey, shift: event.shiftKey },
      { doc: getDocument(), levelId },
    );
  }

  function move(point: Point, event: PointerEvent) {
    if (ruler && points.length === 2) return;
    const snapped = getPoint(point, event);
    setCursor(snapped.point);
    setGuides(snapped.guides);
  }

  function click(point: Point, event: PointerEvent) {
    const next = getPoint(point, event).point;
    if (!ruler && first && points.length >= 3 && next.x === first.x && next.y === first.y) {
      finish(true);
      return;
    }
    if (last && last.x === next.x && last.y === next.y) return;
    if (ruler && points.length === 2) setPoints([next]);
    else setPoints([...points, next]);
    setCursor(next);
    setTyped('');
  }

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      cancel();
      useTransientStore.getState().setTool('select');
      return true;
    }
    if (event.key === 'Backspace') {
      if (typed) setTyped(typed.slice(0, -1));
      else setPoints(points.slice(0, -1));
      return true;
    }
    if (event.key === 'Enter') {
      if (!ruler && typed && last && cursor) {
        const length = numericLength(typed);
        if (!length) {
          useTransientStore.getState().notify('Введіть додатну довжину в сантиметрах.');
          return true;
        }
        const angle = Math.atan2(cursor.y - last.y, cursor.x - last.x);
        const point = {
          x: Math.round(last.x + Math.cos(angle) * length),
          y: Math.round(last.y + Math.sin(angle) * length),
        };
        setPoints([...points, point]);
        setTyped('');
        setCursor(point);
      } else if (points.length >= 2) finish();
      return true;
    }
    if (!ruler && last && /^\d$|^[.,]$/.test(event.key)) {
      if (typed.length < 10) setTyped(typed + event.key);
      return true;
    }
    return false;
  }

  const end = ruler && points.length === 2 ? points[1] : cursor;
  const start = ruler ? first : last;
  const path = end && !(ruler && points.length === 2) ? [...points, end] : points;
  const p = end && worldToScreen(v, end);
  return {
    click,
    move,
    key,
    finish,
    cancel,
    points,
    preview: (
      <>
        {guides.map((guide, index) => (
          <Line
            key={index}
            points={screenPoints(v, guide)}
            stroke={c.guide}
            dash={[4, 4]}
            listening={false}
            perfectDrawEnabled={false}
          />
        ))}
        {path.length > 1 && (
          <Line
            points={screenPoints(v, path)}
            stroke={c.accent}
            strokeWidth={ruler ? 1.5 : Math.max(2, px(v, thicknessMm))}
            opacity={0.65}
            lineJoin="round"
            listening={false}
            perfectDrawEnabled={false}
          />
        )}
        {points.map((point, index) => (
          <Rect
            key={index}
            {...worldToScreen(v, point)}
            offsetX={4}
            offsetY={4}
            width={8}
            height={8}
            stroke={c.accent}
            fill={c.white}
            listening={false}
            perfectDrawEnabled={false}
          />
        ))}
        {p && start && end && (
          <Text
            x={p.x + 12}
            y={p.y - 22}
            fill={c.accent}
            fontSize={13}
            fontStyle="bold"
            fontFamily="system-ui"
            listening={false}
            perfectDrawEnabled={false}
            text={`${typed ? `${typed} см` : formatLengthM(distanceMm(start, end))} · ${Math.round(normalizeDeg(degrees(start, end))) % 360}°`}
          />
        )}
      </>
    ),
  };
}

export function numericLength(value: string) {
  const n = Number(value.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? cmToMm(n) : 0;
}
