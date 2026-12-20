import { useState } from 'react';
import { commandMessages, updateUnderlay, useDocumentStore } from '@/state';
import { Field } from '@/ui';

export function UnderlayInspector({ id }: { id: string }) {
  const image = useDocumentStore((s) => s.doc.underlays[id]);
  const [error, setError] = useState<string>();
  if (!image) return null;
  function toggle(key: 'visible' | 'locked', checked: boolean) {
    const result = updateUnderlay(id, { [key]: checked });
    setError(result.ok ? undefined : commandMessages[result.reason]);
  }
  return (
    <>
      <h3>{image.name}</h3>
      <div className="pair">
        Масштаб{' '}
        <strong>
          {image.mmPerPx.toLocaleString('uk-UA', { maximumSignificantDigits: 6 })} мм/пкс
        </strong>
      </div>
      <fieldset
        className="measurements"
        style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}
        disabled={image.locked}
      >
        <Field
          key={image.opacity}
          label="Прозорість підкладки, %"
          value={String(Math.round(100 - image.opacity * 100))}
          commit={(text) => {
            const percent = Number(text.trim());
            if (!/^\d{1,2}$/.test(text.trim()) || percent > 95)
              return 'Введіть ціле число від 0 до 95.';
            const result = updateUnderlay(id, { opacity: (100 - percent) / 100 });
            return result.ok ? undefined : commandMessages[result.reason];
          }}
        />
      </fieldset>
      <label className="pair">
        Видима на плані
        <input
          type="checkbox"
          checked={image.visible}
          onChange={(event) => toggle('visible', event.currentTarget.checked)}
        />
      </label>
      <label className="pair">
        Заблоковано
        <input
          type="checkbox"
          checked={image.locked}
          onChange={(event) => toggle('locked', event.currentTarget.checked)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <p className="hint">
        Для калібрування в режимі «Будівництво» відкрийте «Підкладка» (U), виберіть це зображення та
        натисніть «Калібрувати».
      </p>
    </>
  );
}
