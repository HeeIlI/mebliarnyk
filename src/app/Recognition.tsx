import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Underlay } from '@/domain';
import { getBlobUrl } from '@/persistence';
import { recognizePlan, type PlanProposal } from '@/recognition';
import { Button, Dialog } from '@/ui';

export function Recognition({ image, close }: { image: Underlay; close: () => void }) {
  const [status, progress] = useState({ stage: 'Завантаження підкладки', ratio: 0 });
  const [error, fail] = useState('');
  const [result, show] = useState<PlanProposal>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    async function load() {
      const src = await getBlobUrl(image.blobId);
      if (!src) throw Error('Зображення підкладки недоступне.');
      if (signal.aborted) return URL.revokeObjectURL(src);
      url = src;
      const img = new Image();
      img.src = src;
      await img.decode();
      signal.throwIfAborted();
      const bitmap = await createImageBitmap(img);
      try {
        const plan = await recognizePlan(bitmap, {
          mmPerPx: image.mmPerPx,
          signal,
          onProgress: (stage, ratio) => progress({ stage, ratio }),
        });
        if (!signal.aborted) show(plan);
      } finally {
        bitmap.close();
      }
    }
    void load().catch((e) => {
      if (!signal.aborted)
        fail(
          e instanceof Error && !(e instanceof DOMException)
            ? e.message
            : 'Не вдалося прочитати підкладку.',
        );
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [image]);

  return createPortal(
    <Dialog title="Розпізнавання плану" close={close}>
      {result ? (
        <p>Знайдено стін: {result.walls.length}</p>
      ) : (
        !error && (
          <>
            <p role="status">
              {status.stage} · {Math.round(status.ratio * 100)} %
            </p>
            <progress aria-label="Розпізнавання" max="1" value={status.ratio} />
          </>
        )
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <Button onClick={close}>Скасувати</Button>
      </footer>
    </Dialog>,
    document.body,
  );
}
