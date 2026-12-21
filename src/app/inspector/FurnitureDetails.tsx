import { LengthField } from './LengthField';
import {
  getParametricGenerator,
  mmToCm,
  cmToMm,
  type Furniture,
  type ParametricParameter,
} from '@/domain';
import { commandMessages, setFurnitureDetails } from '@/state';
import { NumberField, Select } from '@/ui';
import { parseAngle } from '../inputs';
import { FinishField } from './FinishField';

const finishes = [
  ['wood-oak', 'Дуб'],
  ['metal-black', 'Чорний метал'],
  ['fabric-neutral', 'Світла тканина'],
  ['glass-clear', 'Прозоре скло'],
  ['plastic-white', 'Білий пластик'],
  ['ceramic-white', 'Біла кераміка'],
  ['stone-light', 'Світлий камінь'],
] as const;

export function FurnitureDetails({
  item,
  error,
}: {
  item: Furniture;
  error: (message?: string) => void;
}) {
  const model = getParametricGenerator(item.categoryId);
  function apply(change: Parameters<typeof setFurnitureDetails>[1]) {
    const result = setFurnitureDetails(item.id, change);
    const message = result.ok ? undefined : commandMessages[result.reason];
    error(message);
    return message;
  }
  function parameter(key: string, field: ParametricParameter) {
    const value = item.params?.[key] ?? field.default;
    const set = (next: string | number | boolean) =>
      apply({ params: { ...item.params, [key]: next } });
    if (field.type === 'integer')
      return (
        <NumberField
          key={key + String(value)}
          label={field.label + (field.unit ? ' (мм)' : '')}
          value={String(value)}
          commit={(raw) => set(Number(raw))}
        />
      );
    return (
      <label key={key} className="pair">
        {field.label}
        {field.type === 'boolean' ? (
          <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} />
        ) : (
          <Select label={field.label} value={String(value)} onChange={(e) => set(e.target.value)}>
            {Object.entries(field.options).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </label>
    );
  }
  return (
    <details>
      <summary>Додаткові властивості</summary>
      <fieldset disabled={item.locked}>
        <label className="pair">
          Кріплення
          <Select
            label="Кріплення"
            value={item.mount}
            onChange={(e) => {
              const mount = e.target.value;
              if (mount === 'floor' || mount === 'wall' || mount === 'ceiling') apply({ mount });
            }}
          >
            <option value="floor">Підлога</option>
            <option value="wall">Стіна</option>
            <option value="ceiling">Стеля</option>
          </Select>
        </label>
        <LengthField
          key={item.elevationMm}
          label="Над підлогою, см"
          value={String(mmToCm(item.elevationMm))}
          commit={(raw) => {
            const n = parseAngle(raw);
            if (n === undefined || n < 0 || mmToCm(cmToMm(n)) !== n)
              return 'Введіть невід’ємну висоту з точністю до 1 мм.';
            return apply({ elevationMm: cmToMm(n) });
          }}
        />
        <label className="pair">
          Віддзеркалити
          <input
            type="checkbox"
            checked={!!item.mirrored}
            onChange={(e) => apply({ mirrored: e.target.checked })}
          />
        </label>
        {model &&
          Object.entries<ParametricParameter>(model.parameters).map(([key, field]) =>
            parameter(key, field),
          )}
        {model &&
          Object.entries(model.materialSlots).map(([key, slot]) => (
            <FinishField
              key={key}
              title={slot.label}
              label={'Матеріал · ' + slot.label}
              options={finishes}
              value={item.materials?.[key]}
              change={(value) => {
                const materials = { ...item.materials };
                if (value) materials[key] = value;
                else delete materials[key];
                apply({ materials });
              }}
            />
          ))}
      </fieldset>
    </details>
  );
}
