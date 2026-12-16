import { type ReactNode, useMemo } from 'react';
import { formatAreaM2 } from '@/domain';
import { polygonAreaMm2, roomInnerPolygon, selectWarnings } from '@/geometry';
import { getDocument, useTransientStore, useDocumentStore } from '@/state';
import { Icon } from '@/ui';
const saves = {
  saved: 'Збережено',
  saving: 'Зберігаю…',
  error: 'Помилка збереження',
  unavailable: 'Збереження недоступне — зробіть експорт',
};
const forms = new Intl.PluralRules('uk-UA');
export function StatusBar({ total }: { total: ReactNode }) {
  const save = useTransientStore((s) => s.saveStatus);
  const scale = useTransientStore((s) => s.scale);
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const area = useMemo(
    () =>
      formatAreaM2(
        Object.keys(rooms).reduce(
          (sum, id) => sum + polygonAreaMm2(roomInnerPolygon(getDocument(), id)),
          0,
        ),
      ),
    [rooms],
  );
  const count = useDocumentStore((s) => Object.keys(s.doc.furniture).length);
  const alerts = useDocumentStore((s) => selectWarnings(s.doc).count);
  const form = forms.select(count);
  return (
    <footer className="status">
      <span role="status" aria-live="polite" className={save === 'saved' ? 'saved' : 'pending'}>
        {save === 'saved' && <Icon name="check" />}
        {saves[save]}
      </span>
      <span>{area}</span>
      <span>
        {count} {form === 'one' ? 'предмет' : form === 'few' ? 'предмети' : 'предметів'}
      </span>
      <span className={alerts ? 'warning' : ''}>
        <Icon name="warn" />
        Попереджень {alerts}
      </span>
      {total}
      <span className="scale">Масштаб {Math.round((scale / 0.1) * 100)}%</span>
      <span className="version">v0.1.0 · {__APP_VERSION__}</span>
    </footer>
  );
}
