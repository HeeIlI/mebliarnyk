import { lazy, Suspense, type ReactNode, useMemo, useState } from 'react';
import { formatAreaM2 } from '@/domain';
import { roomAreaMm2, selectWarnings } from '@/geometry';
import { getDocument, useTransientStore, useDocumentStore } from '@/state';
import { Button, Icon } from '@/ui';
import { appVersion } from './aboutVersion';
const Settings = lazy(() => import('./Settings').then((m) => ({ default: m.Settings })));
const saves = {
  saved: 'Збережено',
  saving: 'Зберігаю…',
  error: 'Помилка збереження',
  unavailable: 'Збереження недоступне — зробіть експорт',
};
const forms = new Intl.PluralRules('uk-UA');
export function StatusBar({ total }: { total: ReactNode }) {
  const [settings, open] = useState(false);
  const save = useTransientStore((s) => s.saveStatus);
  const scale = useTransientStore((s) => s.scale);
  const levelId = useTransientStore((s) => s.activeLevelId);
  const levelName = useDocumentStore((s) => (levelId ? s.doc.levels[levelId]?.name : undefined));
  const rooms = useDocumentStore((s) => s.doc.rooms);
  const areasChanged = useDocumentStore((s) => s.doc.nodes);
  const thicknessChanged = useDocumentStore((s) => s.doc.walls);
  const area = useMemo(
    () =>
      formatAreaM2(
        Object.keys(rooms).reduce(
          (sum, id) =>
            sum +
            roomAreaMm2({ ...getDocument(), nodes: areasChanged, walls: thicknessChanged }, id),
          0,
        ),
      ),
    [rooms, areasChanged, thicknessChanged],
  );
  const count = useDocumentStore((s) => Object.keys(s.doc.furniture).length);
  const alerts = useDocumentStore((s) => selectWarnings(s.doc).count);
  const form = forms.select(count);
  return (
    <footer className="status">
      {levelName && <span aria-label="Поточний поверх">{levelName}</span>}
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
      <span className="version">
        v{appVersion} · {__APP_VERSION__}
      </span>
      <Button aria-haspopup="dialog" onClick={() => open(true)}>
        Налаштування
      </Button>
      {settings && (
        <Suspense>
          <Settings close={() => open(false)} />
        </Suspense>
      )}
    </footer>
  );
}
