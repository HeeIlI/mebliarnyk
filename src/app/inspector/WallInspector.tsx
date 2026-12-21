import { LengthField } from './LengthField';
import { useState } from 'react';
import { mmToCm, Wall } from '@/domain';
import { MIN_WALL_MM, resolvedWallHeightMm, wallAxis, wallLengthMm } from '@/geometry';
import {
  commandMessages,
  setWallLength,
  updateWall,
  useDocumentStore,
  type CommandResult,
} from '@/state';
import { Select } from '@/ui';
import { dimension } from './dimension';
import { FinishField } from './FinishField';
import { wallFinishes } from './finishes';

const anchors = { start: 'Початок', center: 'Центр', end: 'Кінець' } as const;
const directions = [
  'праворуч',
  'вниз і праворуч',
  'вниз',
  'вниз і ліворуч',
  'ліворуч',
  'вгору і ліворуч',
  'вгору',
  'вгору і праворуч',
];

function message(result: CommandResult) {
  if (result.ok) return;
  if (result.reason === 'tooSmall')
    return 'Довжина кожної стіни має бути від ' + mmToCm(MIN_WALL_MM) + ' см.';
  if (result.reason === 'overlap') return 'Змініть довжину або якір, щоб уникнути перетину.';
  return commandMessages[result.reason];
}

export function WallInspector({ id }: { id: string }) {
  const wall = useDocumentStore((s) => s.doc.walls[id]);
  const length = useDocumentStore((s) => (s.doc.walls[id] ? wallLengthMm(s.doc, id) : 0));
  const height = useDocumentStore((s) => (s.doc.walls[id] ? resolvedWallHeightMm(s.doc, id) : 0));
  const direction = useDocumentStore(({ doc }) => {
    if (!doc.walls[id]) return;
    const [a, b] = wallAxis(doc, id);
    return directions[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];
  });
  const [anchor, setAnchor] = useState<keyof typeof anchors>('start');
  const [error, setError] = useState<string>();
  if (!wall) return null;
  const followsLevel = wall.heightMm === undefined;
  function change(patch: Parameters<typeof updateWall>[1]) {
    setError(message(updateWall(id, patch)));
  }
  return (
    <>
      <h3>{wall.kind === 'wall' ? 'Стіна' : 'Межа'}</h3>
      <div className="measurements">
        <LengthField
          label="Довжина, см"
          {...dimension(length, (mm) => setWallLength(id, mm, anchor), message)}
        />
        <label className="field">
          <span>Якір</span>
          <Select
            label="Якір"
            value={anchor}
            onChange={(e) => {
              const next = e.currentTarget.value;
              if (next === 'start' || next === 'center' || next === 'end') setAnchor(next);
            }}
          >
            {Object.entries(anchors).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <p className="hint">Від початку до кінця — {direction}.</p>
      <label className="pair">
        Тип
        <Select
          label="Тип стіни"
          value={wall.kind}
          onChange={(e) => change({ kind: Wall.shape.kind.parse(e.currentTarget.value) })}
        >
          <option value="wall">Стіна</option>
          <option value="separator">Межа</option>
        </Select>
      </label>
      {error && <p role="alert">{error}</p>}
      {wall.kind === 'wall' && (
        <>
          <div className="measurements">
            <LengthField
              label="Товщина, см"
              {...dimension(wall.thicknessMm, (thicknessMm) => updateWall(id, { thicknessMm }))}
            />
            <fieldset className="measurements" style={{ display: 'block' }} disabled={followsLevel}>
              <LengthField
                key={String(followsLevel)}
                label="Висота, см"
                {...dimension(height, (heightMm) => updateWall(id, { heightMm }))}
              />
            </fieldset>
          </div>
          <label className="pair">
            За поверхом
            <input
              type="checkbox"
              checked={followsLevel}
              onChange={(e) => change({ heightMm: e.currentTarget.checked ? null : height })}
            />
          </label>
          <label className="pair">
            Роль
            <Select
              label="Роль стіни"
              value={wall.role}
              onChange={(e) => change({ role: Wall.shape.role.parse(e.currentTarget.value) })}
            >
              <option value="unknown">Невідомо</option>
              <option value="user-marked-bearing">Несуча</option>
              <option value="user-marked-partition">Перегородка</option>
            </Select>
          </label>
          <h3>Оздоблення за напрямком стіни</h3>
          {(['finishPos', 'finishNeg'] as const).map((side) => {
            const label = side === 'finishPos' ? 'Праворуч' : 'Ліворуч';
            return (
              <FinishField
                key={side}
                title={label}
                label={'Оздоблення ' + label.toLowerCase()}
                value={wall[side]}
                options={wallFinishes}
                change={(value) => change({ [side]: value })}
              />
            );
          })}
        </>
      )}
    </>
  );
}
