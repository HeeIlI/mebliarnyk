import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Underlay } from '@/domain';
import { getBlobUrl } from '@/persistence';
import { recognizePlan, type PlanProposal } from '@/recognition';
import { applyPlanProposal, commandMessages, getDocument, useTransientStore } from '@/state';
import { Button, Dialog } from '@/ui';
import './recognition.css';

const labels = {
  walls: 'Стіни',
  door: 'Двері',
  window: 'Вікна',
  passage: 'Прорізи',
  rooms: 'Кімнати',
};
type Group = keyof typeof labels;

export function Recognition({ image, close }: { image: Underlay; close: () => void }) {
  const [status, progress] = useState({ stage: 'Завантаження підкладки', ratio: 0 });
  const [error, fail] = useState('');
  const [result, show] = useState<{ plan: PlanProposal; url: string }>();
  const [threshold, change] = useState(0);
  const [enabled, toggle] = useState({
    walls: true,
    door: true,
    window: true,
    passage: true,
    rooms: true,
  });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    async function load() {
      const src = await getBlobUrl(image.blobId);
      if (!src) throw Error('Зображення підкладки недоступне.');
      if (signal.aborted) return URL.revokeObjectURL(src);
      url = src;
      const img = new Image();
      img.src = src;
      await img.decode();
      signal.throwIfAborted();
      const bitmap = await createImageBitmap(img);
      try {
        const plan = await recognizePlan(bitmap, {
          mmPerPx: image.mmPerPx,
          signal,
          onProgress: (stage, ratio) => progress({ stage, ratio }),
        });
        if (!signal.aborted) show({ plan, url: src });
      } finally {
        bitmap.close();
      }
    }
    void load().catch((e) => {
      if (!signal.aborted)
        fail(
          e instanceof Error && !(e instanceof DOMException)
            ? e.message
            : 'Не вдалося прочитати підкладку.',
        );
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [image]);

  const plan = result?.plan;
  const accept = (group: Group, confidence: number) =>
    enabled[group] && confidence * 100 >= threshold;
  const walls = plan?.walls.flatMap((w, i) => (accept('walls', w.confidence) ? [i] : [])) ?? [];
  const openings =
    plan?.openings.flatMap((o, i) =>
      walls.includes(o.wall) && accept(o.kind, o.confidence) ? [i] : [],
    ) ?? [];
  const rooms =
    plan?.rooms.flatMap((r, i) => (walls.length && accept('rooms', r.confidence) ? [i] : [])) ?? [];
  function apply() {
    if (!plan || !walls.length) return;
    if (
      getDocument().underlays[image.id] !== image ||
      useTransientStore.getState().activeLevelId !== image.levelId
    )
      return fail('Підкладку змінено. Повторіть розпізнавання.');
    const action = applyPlanProposal(image.levelId, image.id, plan, { walls, openings, rooms });
    if (action.ok) close();
    else fail(commandMessages[action.reason]);
  }
  return createPortal(
    <Dialog title="Розпізнавання плану" close={close}>
      {result && plan ? (
        <section className="plan-review">
          <svg
            role="img"
            aria-label="Попередній перегляд плану"
            viewBox={`0 0 ${image.widthPx} ${image.heightPx}`}
          >
            <image href={result.url} width="100%" height="100%" opacity=".45" />
            <g transform={`scale(${1 / plan.mmPerPx})`}>
              {rooms.map((i) => (
                <polygon
                  key={i}
                  fill="#46bb903d"
                  points={plan.rooms[i]?.polygon.map((p) => p.x + ',' + p.y).join(' ')}
                />
              ))}
              {walls.map((i) => {
                const w = plan.walls[i];
                return (
                  w && (
                    <line
                      key={i}
                      x1={w.a.x}
                      y1={w.a.y}
                      x2={w.b.x}
                      y2={w.b.y}
                      stroke="#146654"
                      strokeWidth={w.thicknessMm}
                    />
                  )
                );
              })}
              {openings.map((i) => {
                const o = plan.openings[i];
                const w = o && plan.walls[o.wall];
                if (!o || !w) return null;
                const angle = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI;
                return (
                  <line
                    key={'o' + i}
                    transform={`translate(${w.a.x} ${w.a.y}) rotate(${angle})`}
                    x1={o.offsetMm}
                    x2={o.offsetMm + o.widthMm}
                    stroke={o.kind === 'window' ? '#1573c4' : '#cc5a12'}
                    strokeWidth={w.thicknessMm * 1.3}
                  />
                );
              })}
            </g>
          </svg>
          {plan.walls.length === 0 ? (
            <p>Стіни не знайдено. Перевірте масштаб і контраст зображення.</p>
          ) : (
            <>
              <div className="plan-types">
                {(Object.keys(labels) as Group[]).map((key) => {
                  const count =
                    key === 'walls'
                      ? walls.length
                      : key === 'rooms'
                        ? rooms.length
                        : openings.filter((i) => plan.openings[i]?.kind === key).length;
                  return (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={enabled[key]}
                        disabled={key !== 'walls' && !walls.length}
                        onChange={() => {
                          toggle({ ...enabled, [key]: !enabled[key] });
                          fail('');
                        }}
                      />
                      {labels[key]} ({count})
                    </label>
                  );
                })}
              </div>
              <label className="pair">
                Поріг впевненості · {threshold} %
                <input
                  type="range"
                  value={threshold}
                  onChange={(e) => {
                    change(e.target.valueAsNumber);
                    fail('');
                  }}
                />
              </label>
            </>
          )}
        </section>
      ) : (
        !error && (
          <>
            <p role="status">
              {status.stage} · {Math.round(status.ratio * 100)} %
            </p>
            <progress aria-label="Розпізнавання" max="1" value={status.ratio} />
          </>
        )
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <Button onClick={close}>Скасувати</Button>
        {plan && (
          <Button className="primary" disabled={!walls.length} onClick={apply}>
            Застосувати
          </Button>
        )}
      </footer>
    </Dialog>,
    document.body,
  );
}
