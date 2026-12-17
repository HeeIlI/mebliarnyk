import { type Point } from '@/domain';
import { getDocument, moveNode, moveWall } from '@/state';
import { Line } from './konva';
import { palette as c } from './palette';
import { report } from './canvasActions';
import { screenPoints } from './LineTool';
import { px, type Viewport } from './viewport';

type Edit = 'wall' | 'wall-node';
export function startWallEdit(kind: Edit, id: string, start: Point) {
  const { nodes, walls } = getDocument();
  const wall = walls[id];
  const a = wall && nodes[wall.startNodeId]?.position;
  const b = wall && nodes[wall.endNodeId]?.position;
  const moved = new Set(kind === 'wall' ? [wall?.startNodeId, wall?.endNodeId] : [id]);
  const affected = Object.values(walls).filter(
    (w) => moved.has(w.startNodeId) || moved.has(w.endNodeId),
  );

  function delta(point: Point) {
    const x = point.x - start.x,
      y = point.y - start.y;
    if (kind === 'wall-node' || !a || !b) return { x, y };
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = (a.y - b.y) / length,
      ny = (b.x - a.x) / length;
    const d = nx * x + ny * y;
    return { x: d * nx, y: d * ny };
  }
  return {
    commit(point: Point) {
      const d = delta(point);
      const n = nodes[id]?.position;
      if (kind === 'wall') report(moveWall(id, { x: Math.round(d.x), y: Math.round(d.y) }));
      else if (n) report(moveNode(id, { x: Math.round(n.x + d.x), y: Math.round(n.y + d.y) }));
    },
    preview(v: Viewport, point: Point) {
      const d = delta(point);
      function at(id: string) {
        const p = nodes[id]?.position;
        return p && moved.has(id) ? { x: p.x + d.x, y: p.y + d.y } : p;
      }
      return affected.map((w) => {
        const a = at(w.startNodeId),
          b = at(w.endNodeId);
        return a && b ? (
          <Line
            key={w.id}
            points={screenPoints(v, [a, b])}
            stroke={c.accent}
            strokeWidth={w.kind === 'wall' ? Math.max(2, px(v, w.thicknessMm)) : 1}
            opacity={0.55}
            listening={false}
            perfectDrawEnabled={false}
          />
        ) : null;
      });
    },
  };
}
