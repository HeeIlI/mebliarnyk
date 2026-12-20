import { DexieProjectRepository } from './repository';
import { Underlay, newId, type ProjectDocument } from '@/domain';
import type { Assets } from '@/io';

const limit = 25 * 1024 * 1024;
export async function prepareImage(input: Blob) {
  if (input.size > limit) throw Error('Зображення перевищує 25 МіБ.');
  const bytes = new Uint8Array(await input.slice(0, 12).arrayBuffer());
  const match = (...prefix: number[]) => prefix.every((n, i) => bytes[i] === n);
  const type = match(137, 80, 78, 71, 13, 10, 26, 10)
    ? 'image/png'
    : match(255, 216, 255)
      ? 'image/jpeg'
      : match(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP'
        ? 'image/webp'
        : undefined;
  if (!type) throw Error('Невідомий формат зображення.');
  let blob = input.slice(0, input.size, type);
  const image = await createImageBitmap(blob);
  try {
    const side = Math.max(image.width, image.height);
    if (side > 12000) throw Error('Завелике зображення.');
    const factor = Math.min(1, 4096 / side);
    const width = Math.max(1, Math.round(image.width * factor)),
      height = Math.max(1, Math.round(image.height * factor));
    if (factor < 1) {
      const canvas =
        typeof OffscreenCanvas === 'function'
          ? new OffscreenCanvas(width, height)
          : document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx || !('drawImage' in ctx)) throw Error('Немає полотна.');
      ctx.drawImage(image, 0, 0, width, height);
      blob =
        'convertToBlob' in canvas
          ? await canvas.convertToBlob({ type })
          : await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Помилка запису'))), type),
            );
      if (blob.size > limit) throw Error('Завелике зображення.');
    }
    return {
      blob,
      width,
      height,
      mime: Underlay.shape.mime.parse(blob.type),
      createdAt: new Date().toISOString(),
    };
  } finally {
    image.close();
  }
}

async function images<T>(run: (table: ReturnType<DexieProjectRepository['images']>) => Promise<T>) {
  const repo = new DexieProjectRepository();
  try {
    return await run(repo.images());
  } finally {
    repo.close();
  }
}

export async function savePlanImage(projectId: string, blob: Blob) {
  const data = await prepareImage(blob);
  const id = newId();
  await images((table) => table.add({ id, projectId, ...data }));
  return id;
}
export async function getBlobUrl(id: string) {
  const row = await images((table) => table.get(id));
  return row ? URL.createObjectURL(row.blob) : undefined;
}

function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error('Помилка читання зображення.'));
    reader.onload = () =>
      resolve((typeof reader.result === 'string' ? reader.result : '').split(',')[1] ?? '');
    reader.readAsDataURL(blob);
  });
}
export async function collectAssets(doc: ProjectDocument) {
  const assets: Assets = {};
  let size = 0;
  for (const id of new Set(Object.values(doc.underlays).map((u) => u.blobId))) {
    const row = await images((table) => table.get(id));
    if (!row) throw Error('Зображення підкладки відсутнє.');
    const { blob, mime } = await prepareImage(row.blob);
    const dataBase64 = await encode(blob);
    size += dataBase64.length;
    if (size > 50 * 1024 * 1024) throw Error('Файл перевищує 50 МіБ.');
    assets[id] = { mime, dataBase64 };
  }
  return assets;
}

export async function restoreAssets(doc: ProjectDocument, assets: Assets) {
  const rows: { id: string; projectId: string; blob: Blob }[] = [];
  const underlays = Object.values(doc.underlays);
  for (const [key, asset] of Object.entries(assets)) {
    const refs = underlays.filter((u) => u.blobId === key);
    if (!refs.length) throw Error('Зайве зображення.');
    const bytes = Uint8Array.from(atob(asset.dataBase64), (c) => c.charCodeAt(0));
    const data = await prepareImage(new Blob([bytes]));
    if (data.mime !== asset.mime) throw Error('Формат зображення не збігається.');
    const known = await images((table) => table.get(key));
    if (known && (await encode(known.blob)) === asset.dataBase64) continue;
    const id = known ? newId() : key;
    rows.push({ id, projectId: doc.id, ...data });
    for (const ref of refs) ref.blobId = id;
  }
  if (rows.length) await images((table) => table.bulkAdd(rows));
}
