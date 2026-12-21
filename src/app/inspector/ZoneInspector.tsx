import { LengthField } from './LengthField';
import { useState } from 'react';
import { formatLengthM } from '@/domain';
import { commandMessages, updateCeilingZone, useDocumentStore, useTransientStore } from '@/state';
import { Button } from '@/ui';
import { dimension } from './dimension';
import { FinishField } from './FinishField';
import { ceilingFinishes } from './finishes';

export function ZoneRows() {
  const zones = useDocumentStore(({ doc }) => doc.ceilingZones);
  const rooms = useDocumentStore(({ doc }) => doc.rooms);
  const level = useTransientStore((s) => s.activeLevelId);
  const selection = useTransientStore((s) => s.selection);
  return Object.values(zones)
    .filter((z) => rooms[z.roomId]?.levelId === level)
    .map((z, i) => (
      <Button
        key={z.id}
        icon="zone"
        className="object"
        aria-pressed={selection.includes(z.id)}
        onClick={() => {
          const ui = useTransientStore.getState();
          ui.setMode('ceiling');
          ui.select([z.id]);
        }}
      >
        <span>
          Зона стелі {i + 1}
          <small>
            {rooms[z.roomId]?.name} · −{formatLengthM(z.dropMm)}
          </small>
        </span>
      </Button>
    ));
}

export function ZoneInspector({ id }: { id: string }) {
  const zone = useDocumentStore(({ doc }) => doc.ceilingZones[id]);
  const [failure, setFailure] = useState<string>();
  if (!zone) return null;
  function change(patch: Parameters<typeof updateCeilingZone>[1]) {
    const result = updateCeilingZone(id, patch);
    setFailure(result.ok ? undefined : commandMessages[result.reason]);
  }
  return (
    <>
      <h3>Зона стелі</h3>
      <LengthField
        label="Опускання, см"
        key={zone.dropMm}
        {...dimension(
          zone.dropMm,
          (dropMm) => updateCeilingZone(id, { dropMm }),
          (result) =>
            result.ok
              ? undefined
              : result.reason === 'invalid'
                ? 'Введіть опускання від 0,1 до 150 см.'
                : commandMessages[result.reason],
        )}
      />
      <FinishField
        title="Матеріал"
        label="Матеріал зони"
        options={ceilingFinishes}
        value={zone.materialId}
        change={(materialId) => change({ materialId })}
      />
      <label className="pair">
        LED-стрічка
        <input
          type="checkbox"
          checked={zone.lightStrip}
          onChange={(e) => change({ lightStrip: e.currentTarget.checked })}
        />
      </label>
      {failure && <p role="alert">{failure}</p>}
    </>
  );
}
