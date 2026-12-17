import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { z } from 'zod';
const root = 'public/catalog/';
const item = z.looseObject({ id: z.string().regex(/^[a-zA-Z0-9_-]+$/), categoryId: z.string() });
const index = existsSync(root + 'index.json');
const data = JSON.parse(await readFile(root + (index ? 'index.json' : 'catalog.json'), 'utf8'));
const rows = index
  ? z.object({ items: z.array(item) }).parse(data).items
  : z.array(item).parse(data);
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto('http://127.0.0.1:5173/src/scene3d/thumbs/');
  await page.waitForFunction(() => typeof window.thumbnail === 'function', undefined, {
    timeout: 10000,
  });
  await mkdir(root + 'thumbs', { recursive: true });
  const files = [];
  for (const row of rows) {
    const result = await page.evaluate((input) => window.thumbnail(input), row);
    if (!result.startsWith('data:image/webp;base64,')) throw Error('WebP encoding unavailable');
    files.push([row.id, Buffer.from(result.split(',')[1], 'base64')]);
  }
  for (const [id, buffer] of files) await writeFile(root + 'thumbs/' + id + '.webp', buffer);
  process.stdout.write(rows.length + ' thumbnails generated\n');
} finally {
  await browser.close();
}
