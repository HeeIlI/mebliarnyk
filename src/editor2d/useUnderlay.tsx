import { PlanImage } from './PlanImage';
import { useRef, useState } from 'react';
import { cmToMm, type Underlay, type Point } from '@/domain';
import {
  getDocument,
  useDocumentStore,
  useTransientStore,
  addUnderlay,
  deleteUnderlay,
  updateUnderlay,
  calibrateUnderlay,
} from '@/state';
import { Layer, Line } from './konva';
import { worldToScreen, type Viewport } from './viewport';
import { report, type CanvasPointer } from './useArrangement';
export type ImageStore = {
  savePlanImage: (projectId: string, blob: Blob) => Promise<string>;
  getBlobUrl: (id: string) => Promise<string | undefined>;
};
let images: ImageStore | undefined;
export function configurePlanImages(store: ImageStore) {
  images = store;
}
const ui = useTransientStore.getState;
export function useUnderlay(v: Viewport, levelId: string) {
  const all = useDocumentStore((s) => s.doc.underlays);
  const entries = Object.values(all).filter((u) => u.levelId === levelId);
  const [chosen, choose] = useState<string>();
  const active = entries.find((u) => u.id === chosen) ?? entries.at(-1);
  const [points, setPoints] = useState<Point[]>([]);
  const tool = useTransientStore((s) => s.tool);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const chooseImage = () => input.current?.click();
  async function load(file: File) {
    const projectId = getDocument().id;
    const mime = file.type;
    if (
      !images ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(mime) ||
      file.size > 30 * 1024 * 1024
    ) {
      ui().notify('Оберіть PNG, JPEG або WebP до 30 МБ.');
      return;
    }
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const widthPx = bitmap.width,
        heightPx = bitmap.height;
      bitmap.close();
      const blobId = await images.savePlanImage(projectId, file);
      if (getDocument().id !== projectId || ui().activeLevelId !== levelId) return;
      const mmPerPx = 4000 / Math.max(widthPx, heightPx);
      const result = addUnderlay({
        blobId,
        levelId,
        name: file.name.slice(0, 80),
        mime: mime as Underlay['mime'],
        origin: { x: 0, y: 0 },
        widthPx,
        heightPx,
        mmPerPx,
        rotationDeg: 0,
        opacity: 0.65,
        visible: true,
        locked: false,
      });
      if (result.ok) {
        choose(result.id);
        setShow(false);
        setPoints([]);
        ui().setTool('calibrate');
      } else report(result);
    } catch {
      ui().notify('Не вдалося прочитати або зберегти зображення.');
    } finally {
      setBusy(false);
    }
  }
  const controls = (
    <>
      <input
        ref={input}
        hidden
        aria-label="План"
        type="file"
        disabled={busy}
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void load(file);
        }}
      />
      <button aria-expanded={show} onClick={() => setShow(!show)}>
        Підкладка
      </button>
      {show && (
        <div className="underlay-options">
          <button type="button" disabled={busy} onClick={chooseImage}>
            Вибрати зображення
          </button>
          {active && (
            <>
              <select
                aria-label="Зображення"
                value={active.id}
                onChange={(e) => {
                  choose(e.target.value);
                  setPoints([]);
                }}
              >
                {entries.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <label>
                Прозорість{' '}
                <input
                  type="range"
                  min="0"
                  max="95"
                  value={Math.round(100 - 100 * active.opacity)}
                  onChange={(e) =>
                    report(
                      updateUnderlay(active.id, {
                        opacity: Math.max(0.05, 1 - Number(e.target.value) * 0.01),
                      }),
                    )
                  }
                />
              </label>
              <button
                onClick={() => report(updateUnderlay(active.id, { visible: !active.visible }))}
              >
                {active.visible ? 'Сховати' : 'Показати'}
              </button>
              <button
                onClick={() => {
                  setPoints([]);
                  setShow(false);
                  ui().setTool('calibrate');
                }}
              >
                Калібрувати
              </button>
              <button
                onClick={() =>
                  report(
                    updateUnderlay(active.id, { rotationDeg: (active.rotationDeg + 90) % 360 }),
                  )
                }
              >
                Повернути 90°
              </button>
              <button
                onClick={() => {
                  report(deleteUnderlay(active.id));
                  ui().setTool('select');
                }}
              >
                Видалити підкладку
              </button>
            </>
          )}
        </div>
      )}
      {tool === 'calibrate' &&
        active &&
        (points.length < 2 ? (
          <span>{points.length ? 'Вкажіть кінець відрізка' : 'Вкажіть початок відрізка'}</span>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const [a, b] = points;
              if (!a || !b) return;
              const patch = calibrateUnderlay(
                active,
                a,
                b,
                cmToMm(Number(new FormData(e.currentTarget).get('length'))),
              );
              if (!patch) {
                ui().notify('Вкажіть дві різні точки й додатну довжину.');
                setPoints([]);
                return;
              }
              report(updateUnderlay(active.id, patch));
              setPoints([]);
              setShow(false);
              ui().setTool('select');
            }}
          >
            <label>
              Реальна довжина, см{' '}
              <input name="length" type="number" step="0.1" min="0.1" required />
            </label>
            <button>Застосувати</button>
          </form>
        ))}
    </>
  );
  return {
    controls,
    chooseImage,
    toggle: () => setShow((open) => !open),
    underlay: entries.length ? (
      <Layer listening={false}>
        {entries.map((u) => (
          <PlanImage images={images} key={u.blobId} u={u} v={v} />
        ))}
      </Layer>
    ) : null,
    overlays:
      tool === 'calibrate' ? (
        <Line
          points={points.flatMap((p) => {
            const q = worldToScreen(v, p);
            return [q.x, q.y, q.x + 1, q.y];
          })}
          stroke="#b12d65"
          strokeWidth={4}
          lineCap="round"
          listening={false}
        />
      ) : null,
    down: ({ point }: CanvasPointer) => {
      if (tool !== 'calibrate' || !active) return false;
      setPoints((old) => (old.length < 2 ? [...old, point] : [point]));
      return true;
    },
    cancel: () => setPoints([]),
  };
}
