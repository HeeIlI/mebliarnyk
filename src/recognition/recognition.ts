import { detectPlan } from './pipeline';
import type { WorkerReply } from './index';

function send(message: WorkerReply) {
  self.postMessage(message);
}

// Otsu threshold on a white background, excluding saturated room fills.
function maskOf(pixels: Uint8ClampedArray) {
  const gray = new Uint8Array(pixels.length / 4);
  const histogram = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < gray.length; i++) {
    const r = pixels[i * 4] ?? 0,
      g = pixels[i * 4 + 1] ?? 0,
      b = pixels[i * 4 + 2] ?? 0;
    const value =
      Math.max(r, g, b) - Math.min(r, g, b) > 60
        ? 255
        : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    gray[i] = value;
    histogram[value] = (histogram[value] ?? 0) + 1;
    total += value;
  }
  let count = 0,
    sum = 0,
    best = 0,
    threshold = -1;
  for (const [value, frequency] of histogram.entries()) {
    count += frequency;
    sum += value * frequency;
    if (!count || count === gray.length) continue;
    const score = (sum * gray.length - total * count) ** 2 / (count * (gray.length - count));
    if (score > best) {
      best = score;
      threshold = value;
    }
  }
  return gray.map((value) => Number(value <= threshold));
}

self.onmessage = ({ data }: MessageEvent<{ image: ImageBitmap; mmPerPx?: number }>) => {
  const { image, mmPerPx } = data;
  try {
    send({ stage: 'Підготовка зображення', ratio: 0 });
    const factor = Math.min(1, 2048 / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * factor));
    const height = Math.max(1, Math.round(image.height * factor));
    const ctx = new OffscreenCanvas(width, height).getContext('2d');
    if (!ctx) throw Error('Не вдалося підготувати полотно.');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    send({ stage: 'Виділення ліній', ratio: 0.15 });
    const mask = maskOf(ctx.getImageData(0, 0, width, height).data);
    send({ stage: 'Пошук стін і отворів', ratio: 0.4 });
    const plan = detectPlan(
      mask,
      width,
      height,
      mmPerPx === undefined ? undefined : mmPerPx / factor,
      () => send({ stage: 'Пошук кімнат', ratio: 0.8 }),
    );
    // Geometry is already in mm. Report the scale of the original bitmap.
    plan.mmPerPx = mmPerPx ?? plan.mmPerPx * factor;
    send({ plan });
  } catch {
    send({ error: 'Не вдалося розпізнати план. Перевірте зображення та масштаб.' });
  } finally {
    image.close();
  }
};
