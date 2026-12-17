import type { ProjectDocument } from '@/domain';
import { footprintAabb, roomFloorPolygon, wallFootprints } from '@/geometry';
import { palette as c } from './palette';
import { fitBounds, worldToScreen, px, type Size } from './viewport';

export function renderPlanThumbnail(doc: ProjectDocument, levelId: string, size: Size | number) {
  const dimensions = typeof size === 'number' ? { width: size, height: size } : size;
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const footprints = Object.values(wallFootprints(doc, levelId));
  const rooms = Object.values(doc.rooms)
    .filter((room) => room.levelId === levelId)
    .map((room) => roomFloorPolygon(doc, room.id));
  const items = Object.values(doc.furniture).filter(
    (item) => item.levelId === levelId && !item.hidden && item.mount === 'floor',
  );
  const points = [...footprints.flat(), ...rooms.flat()];
  for (const item of items) {
    const { minX, minY, maxX, maxY } = footprintAabb(item);
    points.push({ x: minX, y: minY }, { x: maxX, y: maxY });
  }
  const v = fitBounds(
    points.length
      ? points.reduce(
          (b, p) => ({
            minX: Math.min(b.minX, p.x),
            minY: Math.min(b.minY, p.y),
            maxX: Math.max(b.maxX, p.x),
            maxY: Math.max(b.maxY, p.y),
          }),
          { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
        )
      : null,
    dimensions,
  );
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  function paint(polygons: typeof footprints, fill: string) {
    if (!ctx) return;
    ctx.fillStyle = fill;
    for (const polygon of polygons) {
      ctx.beginPath();
      polygon.forEach((point, index) => {
        const { x, y } = worldToScreen(v, point);
        if (index) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
    }
  }
  paint(rooms, c.floor);
  paint(footprints, c.wall);
  for (const item of items) {
    const { x, y } = worldToScreen(v, item.position);
    const w = px(v, item.widthMm),
      h = px(v, item.depthMm);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((item.rotationDeg * Math.PI) / 180);
    ctx.fillStyle = c.fabric[item.categoryId] ?? c.fabric.custom;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  return canvas;
}
