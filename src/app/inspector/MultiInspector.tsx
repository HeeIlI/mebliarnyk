import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { mmToCm, type Furniture, type ProjectDocument } from '@/domain';
import {
  alignSelection,
  duplicateSelection,
  deleteSelection,
  rotateSelection,
  commandMessages,
  distributeSelection,
  useDocumentStore,
  useTransientStore,
  type CommandResult,
} from '@/state';
import { Button } from '@/ui';

const alignments = [
  ['left', 'Лівий край'],
  ['right', 'Правий край'],
  ['hcenter', 'Центр по X'],
  ['vcenter', 'Центр по Y'],
  ['top', 'Верхній край'],
  ['bottom', 'Нижній край'],
] as const;

function selected(doc: ProjectDocument, id: string) {
  if (doc.walls[id]) return 'Стіни';
  if (doc.rooms[id]) return 'Кімнати';
  if (doc.nodes[id]) return 'Вузли';
  if (doc.ceilingZones[id]) return 'Зони стелі';
  if (doc.underlays[id]) return 'Підкладки';
  const opening = doc.openings[id];
  if (opening) return { door: 'Двері', window: 'Вікна', passage: 'Прорізи' }[opening.kind];
  return doc.furniture[id] ?? 'Інші';
}

export function MultiInspector({ ids }: { ids: string[] }) {
  const entries = useDocumentStore(useShallow((s) => ids.map((id) => selected(s.doc, id))));
  const level = useTransientStore((s) => s.activeLevelId);
  const ceiling = useTransientStore((s) => s.mode === 'ceiling');
  const [error, setError] = useState<string>();
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const type = typeof entry === 'string' ? entry : 'Меблі';
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const items = entries.filter((entry): entry is Furniture => typeof entry !== 'string');
  const allFurniture = items.length === ids.length;
  const blocked = !allFurniture
    ? 'Для вирівнювання виберіть лише меблі.'
    : items.some((f) => f.locked || f.hidden)
      ? 'Спочатку покажіть приховані та розблокуйте заблоковані предмети.'
      : items.some((f) => f.levelId !== level || (ceiling && f.mount !== 'ceiling'))
        ? 'Виберіть предмети поточного поверху й режиму.'
        : undefined;

  function finish(result: CommandResult) {
    setError(result.ok ? undefined : commandMessages[result.reason]);
  }
  return (
    <>
      <h3>Вибрано · {ids.length}</h3>
      <p>{Array.from(counts, ([name, count]) => name + ' · ' + count).join(' / ')}</p>
      {allFurniture &&
        (
          [
            ['widthMm', 'Ширина'],
            ['depthMm', 'Глибина'],
            ['heightMm', 'Висота'],
            ['rotationDeg', 'Поворот'],
          ] as const
        ).map(([key, label]) => {
          const n = items[0]?.[key];
          const mixed = n === undefined || items.some((item) => item[key] !== n);
          return (
            <div className="pair" key={key}>
              {label}
              <strong>
                {mixed
                  ? 'Різні'
                  : key === 'rotationDeg'
                    ? n + '°'
                    : mmToCm(n).toLocaleString('uk-UA') + ' см'}
              </strong>
            </div>
          );
        })}
      {blocked && <p className="hint">{blocked}</p>}
      <fieldset className="measurements" disabled={!!blocked} aria-label="Вирівнювання меблів">
        {alignments.map(([mode, label]) => (
          <Button key={mode} onClick={() => finish(alignSelection(mode))}>
            {label}
          </Button>
        ))}
        {(['x', 'y'] as const).map((axis) => (
          <Button
            key={axis}
            disabled={ids.length < 3}
            onClick={() => finish(distributeSelection(axis))}
          >
            Проміжки по {axis.toUpperCase()}
          </Button>
        ))}
      </fieldset>
      <div className="item-actions">
        <Button disabled={!!blocked} icon="copy" onClick={() => finish(duplicateSelection())}>
          Дублювати групу
        </Button>
        <Button disabled={!!blocked} onClick={() => finish(rotateSelection(90))}>
          Повернути групу на 90°
        </Button>
        <Button icon="trash" onClick={() => finish(deleteSelection())}>
          Видалити вибране
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
