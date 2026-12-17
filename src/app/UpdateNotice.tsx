import { useEffect, useState } from 'react';
import { useTransientStore } from '@/state';
import { Button } from '@/ui';
import { desktopMessage, onDesktopMessage } from './desktop';

type Offer = { version: string; notes: string };
export function UpdateNotice() {
  const [offer, setOffer] = useState<Offer>();
  const [dismissed, dismiss] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saveStatus = useTransientStore((state) => state.saveStatus);

  useEffect(() => {
    const stop = onDesktopMessage((data) => {
      if (!data || typeof data !== 'object' || !('type' in data)) return;
      if (
        data.type === 'update-available' &&
        'version' in data &&
        typeof data.version === 'string' &&
        'notes' in data &&
        typeof data.notes === 'string'
      ) {
        setOffer({ version: data.version, notes: data.notes });
      }
      if (data.type === 'update-error' && 'reason' in data && typeof data.reason === 'string') {
        setError(data.reason);
        setBusy(false);
      }
    });
    if (!stop) return;
    const check = () => desktopMessage({ type: 'check-update' });
    check();
    const timer = window.setInterval(check, 60 * 60 * 1000);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (saveStatus === 'saved') desktopMessage({ type: 'update-ready' });
  }, [saveStatus]);

  if (!offer || offer.version === dismissed)
    return error ? (
      <p className="update-notice" role="alert">
        {error}
      </p>
    ) : null;
  return (
    <section className="update-notice" aria-labelledby="update-title">
      <div aria-live="polite">
        <h2 id="update-title">Доступне оновлення {offer.version}</h2>
        {offer.notes && <p className="update-notes">{offer.notes}</p>}
        {busy && <p>Завантажую оновлення…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="update-actions">
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError('');
            desktopMessage({ type: 'install-update', version: offer.version });
          }}
        >
          Оновити зараз
        </Button>
        <Button
          disabled={busy}
          onClick={() => {
            dismiss(offer.version);
            setError('');
          }}
        >
          Пізніше
        </Button>
      </div>
    </section>
  );
}
