import type { Underlay, Point } from '@/domain';
import { proposalPoint, type PlanProposal, type Accepted } from '@/state';
import { Line } from './konva';
import { worldToScreen, type Viewport } from './viewport';
export function ProposalLayer({
  v,
  underlay,
  proposal,
  accepted,
  onChange,
}: {
  v: Viewport;
  underlay: Underlay;
  proposal: PlanProposal;
  accepted: Accepted;
  onChange: (value: Accepted) => void;
}) {
  const screen = (p: Point) => worldToScreen(v, proposalPoint(underlay, proposal.mmPerPx, p));
  function toggle(key: keyof Accepted, i: number) {
    const ids = accepted[key];
    onChange({ ...accepted, [key]: ids.includes(i) ? ids.filter((id) => id !== i) : [...ids, i] });
  }
  function path(key: keyof Accepted, i: number, points: Point[], confidence: number) {
    const on = accepted[key].includes(i);
    return (
      <Line
        key={key + i}
        points={points.flatMap((p) => {
          const q = screen(p);
          return [q.x, q.y];
        })}
        stroke={on ? (confidence >= 0.75 ? '#168978' : '#bf7217') : '#818891'}
        opacity={on ? 1 : 0.45}
        dash={[7, 4]}
        strokeWidth={key === 'openings' ? 6 : 2}
        closed={key === 'rooms'}
        fill={key === 'rooms' ? '#38bfa01a' : undefined}
        hitStrokeWidth={12}
        onPointerDown={(e) => {
          e.cancelBubble = true;
          toggle(key, i);
        }}
      />
    );
  }
  return (
    <>
      {proposal.rooms.map((r, i) => path('rooms', i, r.polygon, r.confidence))}
      {proposal.walls.map((w, i) => path('walls', i, [w.a, w.b], w.confidence))}
      {proposal.openings.map((o, i) => {
        const w = proposal.walls[o.wall];
        if (!w) return null;
        const dx = w.b.x - w.a.x,
          dy = w.b.y - w.a.y,
          length = Math.hypot(dx, dy);
        const at = (d: number) => ({ x: w.a.x + (dx * d) / length, y: w.a.y + (dy * d) / length });
        return path('openings', i, [at(o.offsetMm), at(o.offsetMm + o.widthMm)], o.confidence);
      })}
    </>
  );
}
