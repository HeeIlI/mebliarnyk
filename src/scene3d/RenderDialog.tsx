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
  const busy = progress !== undefined;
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
    <dialog open aria-label="Рендер">
      <h2>Рендер</h2>
      <label>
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
      <button disabled={busy} onClick={() => void start()}>
        Зберегти PNG
      </button>
      <button onClick={() => (busy ? controller.current?.abort() : onClose())}>
        {busy ? 'Скасувати' : 'Закрити'}
      </button>
    </dialog>
  );
}
