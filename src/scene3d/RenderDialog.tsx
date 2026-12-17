import { useEffect, useRef, useState } from 'react';
import { renderStill } from './renderStill';

export function RenderDialog({
  onSave,
  onClose,
}: {
  onSave: (blob: Blob) => void | Promise<void>;
  onClose: () => void;
}) {
  const [size, setSize] = useState(1920);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState('');
  const controller = useRef<AbortController>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);
  const busy = progress !== undefined;
  function dismiss() {
    if (controller.current) controller.current.abort();
    else onClose();
  }
  async function start() {
    const abort = new AbortController();
    controller.current = abort;
    setError('');
    setProgress(0);
    try {
      const blob = await renderStill({
        width: size,
        height: (size * 9) / 16,
        quality: 'high',
        signal: abort.signal,
        onProgress: setProgress,
      });
      await onSave(blob);
      onClose();
    } catch {
      if (!abort.signal.aborted)
        setError('Не вдалося створити знімок. Відкрийте 3D або зменште роздільність.');
    } finally {
      setProgress(undefined);
      controller.current = null;
    }
  }
  return (
    <dialog
      ref={dialog}
      className="still-dialog"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      aria-label="Рендер"
    >
      <h2>Рендер</h2>
      <p>Знімок поточного ракурсу у високій якості, формат 16∶9.</p>
      <label className="field">
        Роздільність{' '}
        <select disabled={busy} value={size} onChange={(e) => setSize(Number(e.target.value))}>
          {[1280, 1920, 3840].map((w) => (
            <option key={w} value={w}>
              {w} × {(w * 9) / 16}
            </option>
          ))}
        </select>
      </label>
      {busy && <progress aria-label="Створення знімка" max={1} value={progress} />}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" className="primary" disabled={busy} onClick={() => void start()}>
          Зберегти PNG
        </button>
        <button type="button" onClick={dismiss}>
          {busy ? 'Скасувати' : 'Закрити'}
        </button>
      </footer>
    </dialog>
  );
}
