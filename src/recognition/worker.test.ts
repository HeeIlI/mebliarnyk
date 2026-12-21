import { afterEach, expect, it, vi } from 'vitest';
import { recognizePlan } from './index';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it('terminates a silent worker after 20 seconds', async () => {
  vi.useFakeTimers();
  const terminate = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      terminate = terminate;
      postMessage() {}
    },
  );
  const task = recognizePlan({ width: 100, height: 100 } as ImageBitmap);
  const check = expect(task).rejects.toMatchObject({ name: 'TimeoutError' });
  await vi.advanceTimersByTimeAsync(19999);
  expect(terminate).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await check;
  expect(terminate).toHaveBeenCalledTimes(1);
});
it('rejects an already cancelled job before creating a worker', async () => {
  const worker = vi.fn();
  vi.stubGlobal('Worker', worker);
  await expect(
    recognizePlan({} as ImageBitmap, { signal: AbortSignal.abort() }),
  ).rejects.toMatchObject({ name: 'AbortError' });
  expect(worker).not.toHaveBeenCalled();
});
