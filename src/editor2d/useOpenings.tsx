import { useRef, useState } from 'react';
import { distanceMm, type Opening, type Point } from '@/domain';
import { clampOpening, openingAt, wallAxis, selectWarnings } from '@/geometry';
import {
  addOpening,
  moveOpening,
  deleteOpenings,
  flipDoor,
  getDocument,
  useDocumentStore,
  useTransientStore,
  commandMessages,
} from '@/state';
import { SymbolOnPlan } from './SymbolOnPlan';
import { type Viewport } from './viewport';
import { report, type CanvasPointer } from './canvasActions';
import { palette as c } from './palette';

type Door = NonNullable<Opening['door']>;
type WindowStyle = NonNullable<Opening['window']>['type'];
type Candidate = { opening: Opening; reason?: 'openingFit' | 'openingOverlap' };
const ui = useTransientStore.getState;
const labels = { door: 'Двері', window: 'Вікно', passage: 'Проріз' };
const leaves: Record<Door['leaf'], string> = {
  single: 'Одностулкові',
  double: 'Двостулкові',
  sliding: 'Розсувні',
  pocket: 'Приховані',
};
const styles: Record<WindowStyle, string> = {
  fixed: 'Глухе',
  casement: 'Розпашне',
  'tilt-turn': 'Поворотно-відкидне',
  sliding: 'Розсувне',
  balcony: 'Балконне',
};
const pickRadiusMm = 200,
  stepMm = 100;

export function useOpenings(v: Viewport, levelId: string) {
  const tool = useTransientStore((s) => s.tool),
    selection = useTransientStore((s) => s.selection);
  const openings = useDocumentStore((s) => s.doc.openings);
  const walls = useDocumentStore((s) => s.doc.walls);
  const warnings = useDocumentStore((s) => selectWarnings(s.doc).openings);
  const [leaf, setLeaf] = useState<Door['leaf']>('single');
  const [style, setStyle] = useState<WindowStyle>('casement');
  const [entry, setEntry] = useState(false);
  const [preview, setPreview] = useState<Candidate>();
  const drag = useRef<{ o: Opening; start: Point; delta: number } | null>(null);
  const kind = tool === 'door' || tool === 'window' || tool === 'passage' ? tool : undefined;
  function cancel() {
    drag.current = null;
    setPreview(undefined);
  }
  function locate(point: Point, alt: boolean): Candidate | undefined {
    const doc = getDocument(),
      original = drag.current?.o;
    if (!kind && !original) return;
    let closest = Infinity,
      candidate: Candidate | undefined;
    for (const wall of Object.values(doc.walls)) {
      if (wall.levelId !== levelId || wall.kind === 'separator') continue;
      const [a, b] = wallAxis(doc, wall.id),
        length = distanceMm(a, b);
      const u = openingAt(doc, wall.id, point);
      const distance = Math.hypot(
        Math.max(0, -u, u - length),
        ((point.y - a.y) * (b.x - a.x) - (point.x - a.x) * (b.y - a.y)) / length,
      );
      if (distance > wall.thicknessMm / 2 + pickRadiusMm || distance >= closest) continue;
      closest = distance;
      const widthMm =
        original?.widthMm ?? (kind === 'window' ? 1200 : kind === 'passage' || entry ? 900 : 800);
      let offsetMm =
        u - widthMm / 2 + (original?.wallId === wall.id ? (drag.current?.delta ?? 0) : 0);
      if (!alt) {
        const center = (length - widthMm) / 2,
          face = wall.thicknessMm / 2;
        const snaps = [
          center,
          face + stepMm * Math.round((offsetMm - face) / stepMm),
          length -
            widthMm -
            face -
            stepMm * Math.round((length - widthMm - face - offsetMm) / stepMm),
        ];
        const hit = snaps.find((n) => Math.abs(n - offsetMm) * v.scale <= 4);
        if (hit !== undefined) offsetMm = hit;
      }
      const o: Opening = {
        ...(original ?? {
          id: 'preview',
          kind: kind ?? 'door',
          widthMm,
          heightMm: kind === 'window' ? 1400 : 2100,
          sillMm: kind === 'window' ? 850 : 0,
          ...(kind === 'door'
            ? { door: { leaf, hinge: 'start', opensTo: 'pos' } }
            : kind === 'window'
              ? { window: { type: style, sections: 2 } }
              : {}),
        }),
        wallId: wall.id,
        offsetMm: Math.round(offsetMm),
      };
      const placement = clampOpening(doc, o, original?.id);
      candidate = { opening: { ...o, offsetMm: placement.offsetMm }, reason: placement.reason };
    }
    return candidate;
  }
  function commit(hit?: Candidate) {
    if (!hit) {
      ui().notify('Вкажіть стіну для отвору.');
      return;
    }
    if (hit.reason) {
      ui().notify(commandMessages[hit.reason]);
      return;
    }
    const { opening: o } = hit;
    const result = drag.current
      ? moveOpening(o.id, { wallId: o.wallId, offsetMm: o.offsetMm })
      : addOpening(o);
    if (report(result)) ui().select([result.id]);
  }
  function down(p: CanvasPointer) {
    if (kind) {
      commit(locate(p.point, p.event.altKey));
      return true;
    }
    const o = p.target?.name() === 'opening' ? openings[p.target.id()] : undefined;
    if (!o || tool !== 'select') return false;
    if (p.event.shiftKey) {
      ui().toggleSelect(o.id);
      return true;
    }
    ui().select([o.id]);
    drag.current = {
      o,
      start: p.point,
      delta: o.offsetMm + o.widthMm / 2 - openingAt(getDocument(), o.wallId, p.point),
    };
    return true;
  }
  function move(p: CanvasPointer) {
    if (kind || drag.current) setPreview(locate(p.point, p.event.altKey));
  }
  function up(p: CanvasPointer) {
    if (!drag.current) return;
    if (distanceMm(drag.current.start, p.point) * v.scale > 3)
      commit(locate(p.point, p.event.altKey));
    cancel();
  }
  function key(e: KeyboardEvent) {
    const next =
      e.code === 'KeyD'
        ? 'door'
        : e.code === 'KeyN'
          ? 'window'
          : e.code === 'KeyP'
            ? 'passage'
            : undefined;
    if (next) {
      ui().setTool(next);
      return true;
    }
    const ids = selection.filter((id) => openings[id]),
      first = ids[0];
    if (!first) return false;
    if (e.code === 'KeyF' && openings[first]?.door) {
      report(flipDoor(first, e.shiftKey ? 'side' : 'hinge'));
      return true;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && tool === 'select') {
      report(deleteOpenings(ids));
      return true;
    }
    return false;
  }
  const symbols = Object.values(openings)
    .filter((o) => walls[o.wallId]?.levelId === levelId)
    .map((o) => (
      <SymbolOnPlan
        key={o.id}
        o={o}
        v={v}
        color={warnings.has(o.id) ? c.danger : selection.includes(o.id) ? c.accent : c.text}
      />
    ));
  const overlay = preview && (
    <SymbolOnPlan o={preview.opening} v={v} preview color={preview.reason ? c.danger : c.accent} />
  );
  const controls = (
    <>
      {(Object.keys(labels) as Opening['kind'][]).map((k) => (
        <button
          key={k}
          aria-pressed={kind === k}
          onClick={() => ui().setTool(kind === k ? 'select' : k)}
        >
          {labels[k]}
        </button>
      ))}
      {kind === 'door' && (
        <>
          <select
            aria-label="Тип дверей"
            value={leaf}
            onChange={(e) => setLeaf(e.target.value as Door['leaf'])}
          >
            {Object.entries(leaves).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <button aria-pressed={entry} onClick={() => setEntry(!entry)}>
            {entry ? 'Вхідні 90 см' : 'Міжкімнатні 80 см'}
          </button>
        </>
      )}
      {kind === 'window' && (
        <select
          aria-label="Тип вікна"
          value={style}
          onChange={(e) => setStyle(e.target.value as WindowStyle)}
        >
          {Object.entries(styles).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      )}
    </>
  );
  return { cancel, down, move, up, key, symbols, overlay, controls };
}
