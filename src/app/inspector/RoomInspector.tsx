import { LengthField } from './LengthField';
import { useState } from 'react';
import { formatAreaM2, formatLengthM, Room } from '@/domain';
import { distanceMm, roomAreaMm2, roomCeilingHeightMm, roomFloorPolygon } from '@/geometry';
import {
  commandMessages,
  deleteRoom,
  updateRoom,
  useDocumentStore,
  type CommandResult,
} from '@/state';
import { Button, Field, Select } from '@/ui';
import { report } from '../hotkeys/hotkeys';
import { dimension } from './dimension';
import { FinishField } from './FinishField';
import { ceilingFinishes, floorMaterials, wallFinishes } from './finishes';

const types: Record<NonNullable<Room['type']>, string> = {
  living: 'Вітальня',
  bedroom: 'Спальня',
  kitchen: 'Кухня',
  bathroom: 'Ванна',
  toilet: 'Вбиральня',
  hall: 'Передпокій',
  corridor: 'Коридор',
  balcony: 'Балкон',
  storage: 'Комора',
  office: 'Кабінет',
  kids: 'Дитяча',
  other: 'Інше',
};
const surfaces = [
  ['floorMaterialId', 'Підлога', 'Матеріал підлоги', floorMaterials],
  ['wallMaterialId', 'Стіни', 'Матеріал стін', wallFinishes],
  ['ceilingMaterialId', 'Стеля', 'Матеріал стелі', ceilingFinishes],
] as const;

const error = (r: CommandResult) => (r.ok ? undefined : commandMessages[r.reason]);

export function RoomInspector({ id }: { id: string }) {
  const room = useDocumentStore(({ doc }) => doc.rooms[id]);
  const height = useDocumentStore(({ doc }) => (doc.rooms[id] ? roomCeilingHeightMm(doc, id) : 0));
  const area = useDocumentStore(({ doc }) => (doc.rooms[id] ? roomAreaMm2(doc, id) : 0));
  const perimeter = useDocumentStore(({ doc }) => {
    if (!doc.rooms[id]) return 0;
    const points = roomFloorPolygon(doc, id);
    return points.reduce(
      (sum, p, i) => sum + distanceMm(p, points[(i + 1) % points.length] ?? p),
      0,
    );
  });
  const [failure, setFailure] = useState<string>();
  if (!room) return null;
  const change = (patch: Parameters<typeof updateRoom>[1]) =>
    setFailure(error(updateRoom(id, patch)));
  return (
    <>
      <Field
        label="Назва кімнати"
        key={room.name}
        value={room.name}
        commit={(name) => error(updateRoom(id, { name }))}
      />
      <label className="pair">
        Тип кімнати
        <Select
          label="Тип кімнати"
          value={room.type ?? ''}
          onChange={(e) =>
            change({ type: Room.shape.type.parse(e.currentTarget.value || undefined) })
          }
        >
          <option value="">Не вказано</option>
          {Object.entries(types).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      <div className="pair">
        Площа підлоги <strong>{formatAreaM2(area)}</strong>
      </div>
      <div className="pair">
        Периметр підлоги <strong>{area > 0 ? formatLengthM(perimeter) : '—'}</strong>
      </div>
      <h3>Оздоблення</h3>
      {surfaces.map(([key, title, label, options]) => (
        <FinishField
          key={key}
          title={title}
          label={label}
          options={options}
          value={room[key]}
          change={(value) => change({ [key]: value })}
        />
      ))}
      {failure && <p role="alert">{failure}</p>}
      <LengthField
        label="Висота стелі, см"
        key={room.ceilingHeightMm ?? 'auto'}
        {...dimension(height, (ceilingHeightMm) => updateRoom(id, { ceilingHeightMm }))}
      />
      <Button
        disabled={room.ceilingHeightMm === undefined}
        onClick={() => change({ ceilingHeightMm: undefined })}
      >
        За висотою поверху
      </Button>
      <Button icon="trash" className="remove" onClick={() => report(deleteRoom(id))}>
        Видалити кімнату
      </Button>
    </>
  );
}
