import type { detectPlan } from './pipeline';

export type PlanProposal = ReturnType<typeof detectPlan>;
export type WorkerReply =
  { stage: string; ratio: number } | { plan: PlanProposal } | { error: string };
type Options = {
  mmPerPx?: number;
  signal?: AbortSignal;
  onProgress?: (stage: string, ratio: number) => void;
};

// The caller retains ownership of the bitmap for preview or retry.
export async function recognizePlan(
  image: ImageBitmap,
  { mmPerPx, signal, onProgress }: Options = {},
): Promise<PlanProposal> {
  signal?.throwIfAborted();
  if (
    !image.width ||
    !image.height ||
    (mmPerPx !== undefined && (!Number.isFinite(mmPerPx) || mmPerPx <= 0))
  )
    throw Error('Некоректне зображення або масштаб.');
  const worker = new Worker(new URL('./recognition.ts', import.meta.url), { type: 'module' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    return await new Promise<PlanProposal>((resolve, reject) => {
      abort = () =>
        reject(
          signal?.reason instanceof Error
            ? signal.reason
            : new DOMException('Розпізнавання скасовано.', 'AbortError'),
        );
      signal?.addEventListener('abort', abort, { once: true });
      timer = setTimeout(
        () => reject(new DOMException('Перевищено час розпізнавання плану.', 'TimeoutError')),
        20000,
      );
      worker.onerror = worker.onmessageerror = () => reject(Error('Помилка обробки плану.'));
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        try {
          if ('error' in data) reject(Error(data.error));
          else if ('plan' in data) {
            onProgress?.('Готово', 1);
            resolve(data.plan);
          } else onProgress?.(data.stage, data.ratio);
        } catch (error) {
          reject(error instanceof Error ? error : Error('Не вдалося оновити прогрес.'));
        }
      };
      worker.postMessage({ image, mmPerPx });
    });
  } finally {
    clearTimeout(timer);
    if (abort) signal?.removeEventListener('abort', abort);
    worker.terminate();
  }
}
