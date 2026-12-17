import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
const root = new URL('../../public/assets/', import.meta.url);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const source = {
  id: slug,
  author: z.string().min(1),
  license: z.enum(['CC0-1.0', 'CC-BY-4.0', 'own']),
  sourceUrl: z.url({ protocol: /^https$/ }),
  modified: z.boolean(),
};
const length = z.int().positive();
const manifest = z
  .strictObject({
    models: z
      .array(
        z.strictObject({
          ...source,
          file: z.string(),
          bboxMm: z.strictObject({ w: length, d: length, h: length }),
          bytes: length,
          triangles: length,
          slots: z.array(slug),
        }),
      )
      .min(40),
    textures: z
      .array(
        z.strictObject({
          ...source,
          files: z.strictObject({ base: z.string(), normal: z.string(), orm: z.string() }),
          tileMm: z.strictObject({ w: length, h: length }),
        }),
      )
      .min(40),
  })
  .parse(JSON.parse(await readFile(new URL('manifest.json', root), 'utf8')));
const attribution = await readFile(new URL('ATTRIBUTION.md', root), 'utf8');
const files = new Set();
let bytes = 0;
for (const item of [...manifest.models, ...manifest.textures]) {
  assert(attribution.includes(item.sourceUrl) && attribution.includes(item.author), item.id);
  const paths = 'file' in item ? [item.file] : Object.values(item.files);
  for (const path of paths) {
    assert(!files.has(path), path);
    files.add(path);
    const model = 'file' in item;
    assert(
      model
        ? path === 'models/' + item.id + '.glb'
        : path.startsWith('textures/' + item.id + '/') &&
            /^textures\/[a-z0-9-]+\/(orm|base|normal)\.webp$/.test(path),
    );
    const data = await readFile(new URL(path, root));
    if (model) {
      assert.equal(data.toString('ascii', 0, 4), 'glTF');
      assert.equal(data.readUInt32LE(8), data.length);
      assert.equal(data.length, item.bytes);
      assert(data.length <= 400000 && item.triangles <= 6000, path);
      bytes += data.length;
    } else {
      assert.equal(data.toString('ascii', 8, 12), 'WEBP');
    }
  }
}
assert(bytes / manifest.models.length <= 150000);
let total = 0;
for (const file of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  const key = relative(fileURLToPath(root), path).split(sep).join('/');
  if (!['manifest.json', 'ATTRIBUTION.md'].includes(key))
    assert(files.has(key), path);
  total += (await readFile(path)).length;
}
assert(total <= 90000000);
process.stdout.write(
  JSON.stringify({ models: manifest.models.length, textures: manifest.textures.length, total }) +
    '\n',
);
