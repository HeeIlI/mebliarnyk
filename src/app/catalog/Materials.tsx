import { useEffect, useState, useRef } from 'react';
import { loadMaterials } from '@/catalog';
import { getDocument, updateRoom, updateWall, useTransientStore } from '@/state';
import { Button, Select } from '@/ui';
import { report } from '../hotkeys/hotkeys';

const surfaces = {
  floorMaterialId: 'Підлога',
  wallMaterialId: 'Стіни',
  ceilingMaterialId: 'Стеля',
  finishPos: 'Стіна праворуч',
  finishNeg: 'Стіна ліворуч',
};
export function Materials({ back, target }: { back: () => void; target?: string }) {
  const [items, show] = useState<Awaited<ReturnType<typeof loadMaterials>>>([]);
  const [surface, set] = useState('floorMaterialId');
  const [error, fail] = useState('');
  const drag = useRef('');
  useEffect(() => {
    void loadMaterials()
      .then(show)
      .catch(() => fail('Не вдалося завантажити матеріали.'));
  }, []);
  function apply(material: string, id = useTransientStore.getState().selection[0] ?? target) {
    const doc = getDocument();
    fail('');
    if (id && doc.rooms[id] && surface.endsWith('MaterialId'))
      report(updateRoom(id, { [surface]: material }));
    else if (id && doc.walls[id] && surface.startsWith('finish'))
      report(updateWall(id, { [surface]: material }));
    else fail('Виберіть кімнату або стіну відповідно до поверхні.');
  }
  useEffect(() => {
    const accepts = (e: DragEvent) =>
      drag.current && e.target instanceof HTMLCanvasElement && e.target.closest('.plan-editor');
    function over(e: DragEvent) {
      if (accepts(e)) e.preventDefault();
    }
    function drop(e: DragEvent) {
      if (!accepts(e)) return;
      e.preventDefault();
      const selected = drag.current;
      drag.current = '';
      void import('@/editor2d').then(({ pickAt }) => {
        const target = pickAt(e.clientX, e.clientY);
        if (target) apply(selected, target.id);
        else fail('Перетягніть матеріал на кімнату або стіну.');
      });
    }
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  });
  return (
    <>
      <Button onClick={back}>Назад до меблів</Button>
      <Select label="Поверхня" value={surface} onChange={(e) => set(e.target.value)}>
        {Object.entries(surfaces).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </Select>
      <p>Натисніть, щоб застосувати до вибраного об’єкта, або перетягніть на план.</p>
      {error && <p role="alert">{error}</p>}
      <div className="measurements">
        {items.map((m) => (
          <Button
            key={m.id}
            draggable
            style={{ whiteSpace: 'normal', flexDirection: 'column' }}
            onClick={() => apply(m.id)}
            onDragStart={(e) => {
              drag.current = m.id;
              e.dataTransfer.setData('application/x-material', m.id);
            }}
            onDragEnd={() => {
              drag.current = '';
            }}
          >
            <span
              style={{
                display: 'block',
                width: '100%',
                height: 40,
                backgroundColor: m.colorHex,
                backgroundSize: 'cover',
                backgroundImage: m.maps
                  ? 'url(' + import.meta.env.BASE_URL + 'assets/' + m.maps.base + ')'
                  : undefined,
              }}
            />
            {m.name}
          </Button>
        ))}
      </div>
    </>
  );
}
