import { it, expect, vi, afterEach } from 'vitest';
import { prepareImage } from './images';
afterEach(() => {
  vi.unstubAllGlobals();
});
it('accepts a PNG named .jpg, using its signature and decoded size', async () => {
  const close = vi.fn();
  vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 640, height: 480, close }));
  const file = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'plan.jpg', {
    type: 'image/jpeg',
  });
  const result = await prepareImage(file);
  expect(result).toMatchObject({ width: 640, height: 480, mime: 'image/png' });
  expect(result.blob.type).toBe('image/png');
  expect(close).toHaveBeenCalledOnce();
});
it('rejects disguised markup and oversized images', async () => {
  const decode = vi.fn(() => Promise.resolve({ width: 12001, height: 400, close: vi.fn() }));
  vi.stubGlobal('createImageBitmap', decode);
  await expect(
    prepareImage(new File(['<html>'], 'image.png', { type: 'image/png' })),
  ).rejects.toThrow();
  expect(decode).not.toHaveBeenCalled();
  await expect(prepareImage(new Blob([new Uint8Array([255, 216, 255])]))).rejects.toThrow();
  expect(decode).toHaveBeenCalledOnce();
});
