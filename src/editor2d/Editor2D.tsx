import { useEffect, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import type { Point } from '@/domain';
import { documentBounds, snapToGrid } from '@/geometry';
import {
  addRoom,
  commandMessages,
  getDocument,
  moveFurniture,
  useDocumentStore,
  useTransientStore,
} from '@/state';
import { Stage, Layer } from './konva';
import { Grid, Structure, Preview, RotateHandle, FurnitureLayer } from './Layers';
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
  | { kind: 'move'; node: Konva.Node; origin: Point }
);
type Event2D = Konva.KonvaEventObject<PointerEvent>;
const snap = (p: Point, alt: boolean) => (alt ? snapToGrid(p, 1) : snapToGrid(p));
const fit = (size: Size) => fitBounds(documentBounds(getDocument()), size);

function Plan({ host, size }: { host: HTMLElement; size: Size }) {
  const [custom, saveView] = useState<{ size: Size; value: Viewport }>();
  const v = useMemo(() => (custom?.size === size ? custom.value : fit(size)), [custom, size]);
  const setView = (value: Viewport) => saveView({ size, value });
  const [preview, setPreview] = useState<ReturnType<typeof normalizeRect> | null>(null);
  const gesture = useRef<Action | null>(null);
  const space = useRef(false);
  const tool = useTransientStore((s) => s.tool);
  const empty = useDocumentStore(
    (s) => !Object.keys(s.doc.rooms).length && !Object.keys(s.doc.furniture).length,
  );
  const canMove = useTransientStore((s) => s.hoverId !== null);
  const { width, height } = size;
  useLayoutEffect(() => {
    ui().setScale(v.scale);
    ui().setViewCenter(snap(screenToWorld(v, { x: width / 2, y: height / 2 }), true));
    if (import.meta.env.DEV || import.meta.env.VITE_E2E === '1') {
      const hooks = {
        worldToScreen: (point: Point) => {
          const { left, top } = host.getBoundingClientRect();
          const p = worldToScreen(v, point);
          return { x: p.x + left, y: p.y + top };
        },
        getViewport: () => ({ ...v }),
        getDocument: () => structuredClone(getDocument()),
      };
      const target = window as Window & { __mebliarnyk?: typeof hooks };
      target.__mebliarnyk = hooks;
      return () => {
        delete target.__mebliarnyk;
      };
    }
  }, [v, host, height, width]);

  const cancel = useCallback(() => {
    const a = gesture.current;
    gesture.current = null;
    if (a?.kind === 'move') a.node.position(a.origin);
    if (a?.kind === 'pan') saveView({ size, value: a.initial });
    setPreview(null);
  }, [size]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.type === 'keyup' && e.code === 'Space') space.current = false;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable="true"],dialog')
      )
        return;
      if (e.key === 'Escape') cancel();
      if (e.code === 'Space' && e.type === 'keydown') space.current = true;
    }
    function blur() {
      space.current = false;
      cancel();
    }
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', blur);
    };
  }, [cancel]);

  function point(e: MouseEvent) {
    const { left, top } = host.getBoundingClientRect();
    return { x: e.clientX - left, y: e.clientY - top };
  }
  function down({ target, evt }: Event2D) {
    if (!evt.isPrimary || evt.button > 1 || gesture.current || target.findAncestor('Transformer'))
      return;
    const start = point(evt),
      pointer = evt.pointerId;
    if (evt.button === 1 || space.current) {
      evt.preventDefault();
      gesture.current = { kind: 'pan', pointer, start, initial: v };
    } else if (tool === 'room') {
      const first = snap(screenToWorld(v, start), evt.altKey);
      gesture.current = { kind: 'room', pointer, start: first };
      setPreview(normalizeRect(first, first));
    } else if (target.name() === 'item') {
      ui().select([target.id()]);
      gesture.current = { kind: 'move', pointer, start, node: target, origin: target.position() };
    } else if (target.name() === 'room') ui().select([target.id()]);
    else ui().clearSelection();
    if (gesture.current && evt.target instanceof Element) evt.target.setPointerCapture(pointer);
  }
  function update(evt: PointerEvent, commit: boolean) {
    const a = gesture.current;
    if (!a || evt.pointerId !== a.pointer) return;
    const p = point(evt);
    if (commit) gesture.current = null;
    if (a.kind === 'room') {
      const rect = normalizeRect(a.start, snap(screenToWorld(v, p), evt.altKey));
      setPreview(commit ? null : rect);
      if (!commit) return;
      const result = addRoom(rect);
      if (result.ok) ui().setTool('select');
      else ui().notify(commandMessages[result.reason]);
      return;
    }
    const dx = p.x - a.start.x,
      dy = p.y - a.start.y;
    if (a.kind === 'pan') {
      setView({ ...v, offsetX: a.initial.offsetX + dx, offsetY: a.initial.offsetY + dy });
      return;
    }
    const pos = { x: a.origin.x + dx, y: a.origin.y + dy };
    if (!commit) {
      a.node.position(pos);
      a.node.getLayer()?.batchDraw();
      return;
    }
    a.node.position(a.origin);
    if (Math.hypot(dx, dy) < 2) return;
    const result = moveFurniture(a.node.id(), snap(screenToWorld(v, pos), evt.altKey));
    if (!result.ok) ui().notify(commandMessages[result.reason]);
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
        {...size}
        onPointerDown={down}
        onPointerMove={(e) => update(e.evt, false)}
        onPointerUp={(e) => update(e.evt, true)}
        onPointerCancel={cancel}
        onWheel={({ evt }) => {
          evt.preventDefault();
          const amount = evt.deltaMode === 1 ? evt.deltaY * 16 : evt.deltaY;
          zoom(Math.exp(-amount * (evt.ctrlKey ? 0.009 : 0.0015)), point(evt));
        }}
        style={{ cursor: tool === 'room' ? 'crosshair' : canMove ? 'move' : 'default' }}
      >
        <Grid v={v} size={size} />
        <Structure v={v} />
        <FurnitureLayer v={v} />
        <Layer>
          <RotateHandle />
          {preview && <Preview v={v} rect={preview} />}
        </Layer>
      </Stage>
      {empty && tool === 'select' && (
        <div className="plan-start">
          <svg
            viewBox="0 0 64 52"
            width="64"
            height="52"
            stroke="currentColor"
            aria-hidden="true"
            fill="none"
          >
            <path d="M7 44V8h49v36H33m-15 0H7m31-36v16h18" strokeWidth="3" strokeLinejoin="round" />
            <path d="M18 44V29a15 15 0 0 1 15 15M1 3h61M7 0v6m49-6v6" />
          </svg>
          <strong>Почніть з кімнати</strong>
          <span>Оберіть інструмент „Кімната“ і протягніть прямокутник</span>
          <button type="button" onClick={() => ui().setTool('room')}>
            Намалювати кімнату
          </button>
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
          onClick={() => setView(fit(size))}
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

export function Editor2D() {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{ host: HTMLElement; size: Size }>();
  const epoch = useDocumentStore((s) => s.epoch);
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
      {layout && <Plan key={epoch} {...layout} />}
    </div>
  );
}
