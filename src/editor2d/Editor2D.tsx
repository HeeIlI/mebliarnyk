import { useOpenings } from './useOpenings';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type Konva from 'konva';
import { distanceMm, type Point } from '@/domain';
import { documentBounds, roomAreaM2, snapToGrid, wallAxis } from '@/geometry';
import {
  addRoomRect,
  deleteWalls,
  getDocument,
  setWallLength,
  useDocumentStore,
  useTransientStore,
} from '@/state';
import { Stage, Layer } from './konva';
import { Grid, Preview, RotateHandle, FurnitureLayer } from './Layers';
import { Structure, WallHandles } from './Structure';
import { useEditorExtensions } from './EditorExtensions';
import { numericLength, useLineTool } from './LineTool';
import { startWallEdit } from './WallEdit';
import { WallLengthInput } from './WallLengthInput';
import { bindCanvas } from './canvasApi';
import { report, type CanvasPointer } from './canvasActions';
import { ToolHints } from './ToolHints';
import {
  fitBounds,
  normalizeRect,
  worldToScreen,
  screenToWorld,
  zoomAround,
  type Size,
  type Viewport,
} from './viewport';
import './editor.css';

const ui = useTransientStore.getState;
type Action = { pointer: number; start: Point } & (
  | { kind: 'room' }
  | { kind: 'pan'; initial: Viewport }
  | { kind: 'edit'; edit: ReturnType<typeof startWallEdit> }
);
type Event2D = Konva.KonvaEventObject<PointerEvent>;
const grid = (p: Point, alt: boolean) => snapToGrid(p, alt ? 1 : undefined);
function fit(size: Size, levelId: string) {
  const doc = getDocument();
  return fitBounds(
    documentBounds({
      ...doc,
      walls: Object.fromEntries(Object.entries(doc.walls).filter(([, w]) => w.levelId === levelId)),
      furniture: Object.fromEntries(
        Object.entries(doc.furniture).filter(([, f]) => f.levelId === levelId && !f.hidden),
      ),
    }),
    size,
  );
}

function Plan({
  host,
  size,
  levelId,
  openExample,
}: {
  host: HTMLElement;
  size: Size;
  levelId: string;
  openExample?: () => void;
}) {
  const [custom, saveView] = useState<{ size: Size; value: Viewport }>();
  const v = useMemo(
    () => (custom?.size === size ? custom.value : fit(size, levelId)),
    [custom, size, levelId],
  );
  const setView = (value: Viewport) => saveView({ size, value });
  const [preview, setPreview] = useState<ReturnType<typeof normalizeRect> | null>(null);
  const [editPreview, setEditPreview] = useState<ReactNode>();
  const [lengthField, setLengthField] = useState<{ id: string; at: Point; mm: number }>();
  const [thickness, setThickness] = useState(100);
  const gesture = useRef<Action | null>(null);
  const stage = useRef<Konva.Stage>(null);
  const space = useRef(false);
  const lastClick = useRef<{ screen: Point; time: number } | undefined>(undefined);
  const tool = useTransientStore((s) => s.tool);
  const building = useTransientStore((s) => s.mode === 'build');
  const canMove = useTransientStore((s) => s.hoverId !== null);
  const empty = useDocumentStore(
    (s) =>
      !Object.values(s.doc.walls).some((w) => w.levelId === levelId) &&
      !Object.values(s.doc.furniture).some((f) => f.levelId === levelId),
  );
  const openings = useOpenings(v, levelId);
  const extensions = useEditorExtensions({ v, levelId, size, host });
  const line = useLineTool(v, levelId, thickness, tool === 'measure');
  const lineActive = tool === 'wall' || tool === 'measure';
  const { width, height } = size;

  useLayoutEffect(() => {
    ui().setScale(v.scale);
    ui().setViewCenter(grid(screenToWorld(v, { x: width / 2, y: height / 2 }), true));
    const unbind = stage.current && bindCanvas({ host, v, stage: stage.current });
    if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') {
      const hooks = {
        worldToScreen: (point: Point) => {
          const { left, top } = host.getBoundingClientRect();
          const p = worldToScreen(v, point);
          return { x: p.x + left, y: p.y + top };
        },
        getViewport: () => ({ ...v }),
        getDocument: () => structuredClone(getDocument()),
        roomAreas: () => {
          const doc = getDocument();
          return Object.fromEntries(
            Object.values(doc.rooms)
              .filter((r) => r.levelId === levelId)
              .map((r) => [r.id, roomAreaM2(doc, r.id)]),
          );
        },
      };
      const target = window as Window & { __mebliarnyk?: typeof hooks };
      target.__mebliarnyk = hooks;
      return () => {
        unbind?.();
        delete target.__mebliarnyk;
      };
    }
    return () => {
      unbind?.();
    };
  }, [v, host, height, width, levelId]);

  function cancel() {
    const a = gesture.current;
    gesture.current = null;
    if (a?.kind === 'pan') setView(a.initial);
    setPreview(null);
    setEditPreview(undefined);
    extensions.cancel();
    openings.cancel();
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.type === 'keyup') {
        if (e.code === 'Space') space.current = false;
        return;
      }
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return;
      if (e.code === 'Space') space.current = true;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const inBuildMode = ui().mode === 'build';
      const newTool = inBuildMode && e.code === 'KeyW' ? 'wall' : undefined;
      if ((!e.shiftKey && extensions.key(e)) || (inBuildMode && openings.key(e))) {
        e.preventDefault();
        return;
      }
      if (newTool) {
        cancel();
        line.cancel();
        ui().setTool(newTool);
        e.preventDefault();
      } else if (lineActive && line.key(e)) {
        e.preventDefault();
      } else if (e.key === 'Escape') {
        cancel();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const ids = ui().selection.filter((id) => getDocument().walls[id]);
        if (ids.length) {
          e.preventDefault();
          report(deleteWalls(ids));
        }
      }
    }
    function blur() {
      space.current = false;
      cancel();
      line.cancel();
    }
    const unsubscribe = useTransientStore.subscribe((value, old) => {
      if (value.tool !== old.tool || value.mode !== old.mode) {
        line.cancel();
        cancel();
        setLengthField(undefined);
      }
    });
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    window.addEventListener('blur', blur);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      window.removeEventListener('blur', blur);
    };
  });

  function screen(event: MouseEvent) {
    const { left, top } = host.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }
  function pointer(event: PointerEvent, target: Konva.Node): CanvasPointer {
    const p = screen(event);
    return { screen: p, point: screenToWorld(v, p), event, target };
  }
  function down({ target, evt }: Event2D) {
    if (!evt.isPrimary || evt.button > 1 || gesture.current || target.findAncestor('Transformer'))
      return;
    const p = pointer(evt, target);
    let handled = true;
    if (evt.button === 1 || space.current || tool === 'pan') {
      evt.preventDefault();
      gesture.current = { kind: 'pan', pointer: evt.pointerId, start: p.screen, initial: v };
    } else if (lineActive) {
      const previous = lastClick.current;
      if (
        tool === 'wall' &&
        previous &&
        line.points.length >= 2 &&
        evt.timeStamp - previous.time < 400 &&
        distanceMm(p.screen, previous.screen) < 4
      ) {
        line.finish();
        lastClick.current = undefined;
      } else {
        lastClick.current = { screen: p.screen, time: evt.timeStamp };
        line.click(p.point, evt);
      }
    } else if (tool === 'room') {
      const first = grid(p.point, evt.altKey);
      gesture.current = { kind: 'room', pointer: evt.pointerId, start: first };
      setPreview(normalizeRect(first, first));
    } else if (openings.down(p) || extensions.down(p)) {
      // The active extension owns this gesture.
    } else if (tool === 'select' && (target.name() === 'wall' || target.name() === 'wall-node')) {
      const id = target.id();
      if (target.name() === 'wall' && evt.shiftKey) {
        ui().toggleSelect(id);
      } else {
        const kind = target.name() === 'wall' ? 'wall' : 'wall-node';
        if (kind === 'wall') ui().select([id]);
        const edit = startWallEdit(kind, id, p.point);
        gesture.current = { kind: 'edit', pointer: evt.pointerId, start: p.screen, edit };
      }
    } else {
      handled = false;
      if (target.name() !== 'wall-length') ui().clearSelection();
    }
    if (handled && evt.target instanceof Element) evt.target.setPointerCapture(evt.pointerId);
  }
  function update({ evt, target }: Event2D, commit: boolean) {
    const p = pointer(evt, target);
    const a = gesture.current;
    if (!a) {
      if (lineActive && !commit) line.move(p.point, evt);
      if (commit) openings.up(p);
      else openings.move(p);
      if (commit) extensions.up(p);
      else extensions.move(p);
      return;
    }
    if (evt.pointerId !== a.pointer) return;
    if (commit) gesture.current = null;
    if (a.kind === 'room') {
      const rect = normalizeRect(a.start, grid(p.point, evt.altKey));
      setPreview(commit ? null : rect);
      if (commit && report(addRoomRect({ levelId, ...rect }))) ui().setTool('select');
      return;
    }
    const dx = p.screen.x - a.start.x,
      dy = p.screen.y - a.start.y;
    if (a.kind === 'pan') {
      setView({ ...a.initial, offsetX: a.initial.offsetX + dx, offsetY: a.initial.offsetY + dy });
      return;
    }
    const next = grid(p.point, evt.altKey);
    if (!commit) setEditPreview(a.edit.preview(v, next));
    else {
      setEditPreview(undefined);
      if (Math.hypot(dx, dy) >= 2) a.edit.commit(next);
    }
  }
  function doubleClick({ target, evt }: Konva.KonvaEventObject<MouseEvent>) {
    if (tool !== 'select' || target.name() !== 'wall-length') return;
    const id = target.id();
    const [a, b] = wallAxis(getDocument(), id);
    setLengthField({ id, at: screen(evt), mm: Math.round(distanceMm(a, b)) });
  }
  const zoom = (factor: number, at = { x: width / 2, y: height / 2 }) => {
    if (!gesture.current)
      saveView((old) => ({
        size,
        value: zoomAround(old?.size === size ? old.value : v, at, factor),
      }));
  };

  return (
    <>
      <Stage
        ref={stage}
        {...size}
        onPointerDown={down}
        onPointerMove={(e) => update(e, false)}
        onPointerUp={(e) => update(e, true)}
        onPointerCancel={cancel}
        onDblClick={doubleClick}
        onWheel={({ evt }) => {
          evt.preventDefault();
          const amount = evt.deltaMode === 1 ? evt.deltaY * 16 : evt.deltaY;
          zoom(Math.exp(-amount * (evt.ctrlKey ? 0.009 : 0.0015)), screen(evt));
        }}
        style={{
          cursor:
            tool === 'select'
              ? canMove
                ? 'move'
                : 'default'
              : tool === 'pan'
                ? 'grab'
                : 'crosshair',
        }}
      >
        <Grid v={v} size={size} />
        {extensions.underlay}
        <Structure v={v} levelId={levelId} symbols={openings.symbols} />
        <FurnitureLayer v={v} levelId={levelId} />
        <Layer>
          <RotateHandle />
          <WallHandles v={v} levelId={levelId} />
          {preview && <Preview v={v} rect={preview} />}
          {lineActive && line.preview}
          {editPreview}
          {extensions.overlays}
          {openings.overlay}
        </Layer>
      </Stage>
      <div className="plan-tools" role="group" aria-label="Інструменти полотна">
        {building && (
          <button
            type="button"
            aria-pressed={tool === 'wall'}
            title="Стіна (W)"
            onClick={() => ui().setTool(tool === 'wall' ? 'select' : 'wall')}
          >
            Стіна
          </button>
        )}
        <button
          type="button"
          aria-pressed={tool === 'measure'}
          onClick={() => ui().setTool(tool === 'measure' ? 'select' : 'measure')}
        >
          Лінійка
        </button>
        {building && openings.controls}
        {tool === 'wall' && (
          <select
            aria-label="Товщина стіни"
            value={thickness}
            onChange={(e) => setThickness(Number(e.target.value))}
          >
            {[100, 120, 200, 250].map((n) => (
              <option key={n} value={n}>
                {n} мм
              </option>
            ))}
          </select>
        )}
      </div>
      <ToolHints />
      {extensions.controls}
      {lengthField && (
        <WallLengthInput
          at={lengthField.at}
          lengthMm={lengthField.mm}
          onClose={() => setLengthField(undefined)}
          onSubmit={(text) => {
            const value = numericLength(text);
            if (!value) {
              ui().notify('Введіть додатну довжину в сантиметрах.');
              return false;
            }
            return report(setWallLength(lengthField.id, value, 'start'));
          }}
        />
      )}
      {building &&
        empty &&
        tool === 'select' &&
        !Object.values(getDocument().underlays).some((u) => u.levelId === levelId && u.visible) && (
          <div className="plan-start">
            <svg
              viewBox="0 0 64 52"
              width="64"
              height="52"
              stroke="currentColor"
              aria-hidden="true"
              fill="none"
            >
              <path
                d="M7 44V8h49v36H33m-15 0H7m31-36v16h18"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path d="M18 44V29a15 15 0 0 1 15 15M1 3h61M7 0v6m49-6v6" />
            </svg>
            <button type="button" title="Стіна (W)" onClick={() => ui().setTool('wall')}>
              Намалювати стіни
            </button>
            <button type="button" onClick={extensions.chooseImage}>
              Завантажити план з картинки
            </button>
            {openExample && (
              <button type="button" onClick={openExample}>
                Відкрити приклад
              </button>
            )}
          </div>
        )}
      <div className="plan-controls">
        <button type="button" aria-label="Зменшити масштаб" onClick={() => zoom(0.8)}>
          −
        </button>
        <button
          type="button"
          title="Вмістити весь план"
          aria-label="Вмістити весь план"
          onClick={() => setView(fit(size, levelId))}
        >
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M3 8V3h5m4 0h5v5M3 12v5h5m4 0h5v-5" />
          </svg>
        </button>
        <button type="button" aria-label="Збільшити масштаб" onClick={() => zoom(1.25)}>
          +
        </button>
      </div>
    </>
  );
}

export function Editor2D({ openExample }: { openExample?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{ host: HTMLElement; size: Size }>();
  const epoch = useDocumentStore((s) => s.epoch);
  const level = useTransientStore((s) => s.activeLevelId);
  const levelId = useDocumentStore((s) =>
    level && s.doc.levels[level]
      ? level
      : Object.values(s.doc.levels).reduce<{ id: string; order: number } | undefined>(
          (first, candidate) => (!first || candidate.order < first.order ? candidate : first),
          undefined,
        )?.id,
  );
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    const observer = new ResizeObserver(() => {
      const width = host.clientWidth,
        height = host.clientHeight;
      if (width && height) setLayout({ host, size: { width, height } });
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="plan-editor" data-testid="editor2d">
      {layout && levelId && (
        <Plan key={`${epoch}:${levelId}`} {...layout} levelId={levelId} openExample={openExample} />
      )}
    </div>
  );
}
