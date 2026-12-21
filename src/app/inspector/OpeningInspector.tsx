import { LengthField } from './LengthField';
import { useState } from 'react';
import { cmToMm, isMm, mmToCm, type Opening } from '@/domain';
import { clampOpening, wallLengthMm } from '@/geometry';
import {
  commandMessages,
  flipDoor,
  getDocument,
  moveOpening,
  updateOpening,
  useDocumentStore,
  type CommandResult,
} from '@/state';
import { Select } from '@/ui';

const kinds = { door: 'Двері', window: 'Вікно', passage: 'Проріз' };
const leaves = {
  single: 'Одностулкові',
  double: 'Двостулкові',
  sliding: 'Розсувні',
  pocket: 'Приховані',
};
const styles = {
  fixed: 'Глухе',
  casement: 'Розпашне',
  'tilt-turn': 'Поворотно-відкидне',
  sliding: 'Розсувне',
  balcony: 'Балконне',
};
const sections = { '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6' };

function error(result: CommandResult) {
  return result.ok ? undefined : commandMessages[result.reason];
}

export function OpeningInspector({ id }: { id: string }) {
  const opening = useDocumentStore((s) => s.doc.openings[id]);
  const length = useDocumentStore((s) =>
    s.doc.openings[id] ? wallLengthMm(s.doc, s.doc.openings[id].wallId) : 0,
  );
  const [failure, setFailure] = useState<string>();
  if (!opening) return null;
  const { kind, door, window: frame, widthMm, heightMm, offsetMm, sillMm } = opening;

  function choice<K extends string>(
    label: string,
    value: string,
    options: Record<K, string>,
    apply: (key: K) => CommandResult,
  ) {
    return (
      <label className="field">
        <span>{label}</span>
        <Select
          label={label}
          value={value}
          onChange={(event) => setFailure(error(apply(event.target.value as K)))}
        >
          {Object.entries<string>(options).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </Select>
      </label>
    );
  }

  function dimension(
    label: string,
    mm: number,
    field: 'widthMm' | 'heightMm' | 'sillMm' | 'start' | 'end',
  ) {
    return (
      <LengthField
        label={label}
        key={field + mm}
        value={String(mmToCm(mm)).replace('.', ',')}
        commit={(text) => {
          const cm = Number(text.replace(',', '.'));
          const value = cmToMm(cm);
          if (!isMm(value) || mmToCm(value) !== cm || value < 0)
            return 'Введіть невід’ємну відстань із точністю до 1 мм.';
          if ((field === 'widthMm' || field === 'heightMm') && !value)
            return 'Розмір має бути більшим за нуль.';
          const move = field === 'start' || field === 'end';
          const offset = field === 'end' ? length - widthMm - value : value;
          const patch = move ? { offsetMm: offset } : { [field]: value };
          const doc = getDocument();
          const current = doc.openings[id];
          if (!current) return commandMessages.missing;
          const candidate = { ...current, ...patch };
          const fit = clampOpening(doc, candidate, id);
          if (fit.reason) return commandMessages[fit.reason];
          // Direct entry must not silently slide the opening to the nearest corner.
          if (fit.offsetMm !== candidate.offsetMm) return commandMessages.openingFit;
          return error(move ? moveOpening(id, { offsetMm: offset }) : updateOpening(id, patch));
        }}
      />
    );
  }

  function changeKind(next: Opening['kind']) {
    return updateOpening(id, {
      kind: next,
      sillMm: 0,
      door: next === 'door' ? { leaf: 'single', hinge: 'start', opensTo: 'pos' } : undefined,
      window: next === 'window' ? { type: 'casement', sections: 2 } : undefined,
    });
  }

  return (
    <>
      {choice('Тип отвору', kind, kinds, changeKind)}
      <div className="measurements">
        {dimension('Ширина, см', widthMm, 'widthMm')}
        {dimension('Висота, см', heightMm, 'heightMm')}
        {dimension('Від початку, см', offsetMm, 'start')}
        {dimension('Від кінця, см', length - widthMm - offsetMm, 'end')}
      </div>
      {door && (
        <>
          {choice('Полотно дверей', door.leaf, leaves, (leaf) =>
            updateOpening(id, { door: { ...door, leaf } }),
          )}
          {door.leaf === 'single' &&
            choice('Петлі', door.hinge, { start: 'З боку початку', end: 'З боку кінця' }, () =>
              flipDoor(id, 'hinge'),
            )}
          {(door.leaf === 'single' || door.leaf === 'double') &&
            choice(
              'Відчинення',
              door.opensTo,
              { pos: 'Праворуч від осі', neg: 'Ліворуч від осі' },
              () => flipDoor(id, 'side'),
            )}
        </>
      )}
      {frame && (
        <>
          {choice('Конструкція вікна', frame.type, styles, (type) =>
            updateOpening(id, { window: { ...frame, type } }),
          )}
          <div className="measurements">
            {dimension('Підвіконня, см', sillMm, 'sillMm')}
            {choice('Секції', String(frame.sections), sections, (n) =>
              updateOpening(id, { window: { ...frame, sections: Number(n) } }),
            )}
          </div>
        </>
      )}
      {opening.modelId && <p className="hint">Модель · {opening.modelId}</p>}
      {opening.frameMaterialId && <p className="hint">Рама · {opening.frameMaterialId}</p>}
      {failure && <p role="alert">{failure}</p>}
    </>
  );
}
