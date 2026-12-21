// Local production assets: node e2e/local.mjs <base-url> <short-sha>
// Uses only visible controls and exported files; each browser has a clean profile.
import assert from 'node:assert/strict';
import process from 'node:process';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, expect } from '@playwright/test';

const [base, sha] = process.argv.slice(2);
assert(base && sha, 'Specify base URL and expected short revision');
const options = process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: 'chromium' };
const viewport = { width: 1440, height: 900 };

async function run(browser) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  const catalog = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().endsWith('catalog/catalog.json'))
      catalog.push([response.url(), response.status()]);
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const saved = () => expect(page.getByRole('status')).toContainText('Збережено');
  const canvas = page.getByTestId('editor2d').locator('canvas').first();
  async function download() {
    const pending = page.waitForEvent('download');
    await button('Експорт').click();
    const file = await pending;
    const path = await file.path();
    const data = JSON.parse(await readFile(path, 'utf8'));
    assert.equal(data.format, 'mebliarnyk');
    assert.equal(data.schemaVersion, 1);
    return { path, doc: data.document };
  }
  async function drag(from, to) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();
  }
  await page.goto(base);
  await expect(canvas).toBeVisible();
  await expect(page.getByText(sha, { exact: false }).first()).toBeVisible();
  if (sha !== 'dev')
    assert.equal(
      await page.evaluate(() => '__mebliarnyk' in window || '__sceneStats' in window),
      false,
    );
  await button('Кімната').click();
  const box = await canvas.boundingBox();
  // The default visible envelope is 4.8 m by 4.9 m with 10% margins.
  const scale = Math.min(box.width / 4800, box.height / 4900) * 0.8;
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const x = 1800 * scale,
    y = 2100 * scale;
  await drag({ x: centre.x - x, y: centre.y - y }, { x: centre.x + x, y: centre.y + y });
  await button('Диван').click();
  const width = page.getByLabel('Ширина, см');
  await width.fill('200');
  await width.press('Enter');
  const { doc: before } = await download();
  assert.equal(Object.keys(before.rooms).length, 1);
  const points = Object.values(before.nodes).map((node) => node.position);
  const extent = (key) =>
    Math.max(...points.map((p) => p[key])) - Math.min(...points.map((p) => p[key]));
  assert.deepEqual([extent('x'), extent('y')], [3600, 4200]);
  const [sofa] = Object.values(before.furniture);
  assert.equal(sofa.widthMm, 2000);

  await button('2D + 3D').click();
  const scene = page.getByTestId('scene3d').locator('canvas');
  await expect(scene.or(page.getByText('3D недоступне на цьому пристрої'))).toBeVisible({
    timeout: 15000,
  });
  const webgl = await scene.isVisible();
  if (webgl) {
    await button('Згори').click();
    await button('Перспектива').click();
  }
  await button('2D').click();
  await button('Вибір').click();
  await expect.poll(() => canvas.boundingBox()).toEqual(box);
  await drag(centre, { x: centre.x + 40, y: centre.y + 30 });
  const { doc: moved } = await download();
  assert.notDeepEqual(moved.furniture[sofa.id].position, sofa.position);
  await button('Скасувати дію').click();
  assert.deepEqual((await download()).doc.furniture, before.furniture);
  await button('Повторити дію').click();
  assert.deepEqual((await download()).doc.furniture, moved.furniture);

  await button('Каталог').click();
  await page.getByLabel('Пошук товарів').fill('ліжко 160');
  await page.getByLabel('Магазин').selectOption('Епіцентр');
  await button('Додати Ліжко Меблі Прогрес Лілі 160×200 см').click();
  await expect(page.getByText(/Сума неповна/)).toBeVisible();
  await expect(page.getByText(/Ціна невідома/i).first()).toBeVisible();
  await expect(page.getByText(/22\s?278(?:[,.]00)?\s*(?:грн|₴)/).first()).toBeVisible();
  assert(
    catalog.some(
      ([url, status]) => url === new URL('catalog/catalog.json', base).href && status === 200,
    ),
  );
  await saved();
  const { doc: complete } = await download();
  assert.equal(Object.keys(complete.furniture).length, 2);
  await page.reload();
  await expect(canvas).toBeVisible();
  await saved();
  const backup = await download();
  assert.deepEqual(backup.doc, complete);
  await button('Новий проєкт').click();
  await button('Створити').click();
  assert.deepEqual((await download()).doc.furniture, {});
  const pending = page.waitForEvent('filechooser');
  await button('Імпорт').click();
  await (await pending).setFiles(backup.path);
  await button('Імпортувати').click();
  await saved();
  assert.deepEqual((await download()).doc, complete);
  assert.deepEqual(errors, []);
  process.stdout.write(
    JSON.stringify({
      base,
      sha,
      browser: browser.browserType().name(),
      version: browser.version(),
      webgl,
      catalog,
      errors,
    }) + '\n',
  );
}

for (const [engine, args] of [
  [chromium, options],
  [firefox, {}],
]) {
  const browser = await engine.launch(args);
  try {
    await run(browser);
  } catch (error) {
    process.stderr.write(engine.name() + ': ' + String(error.stack ?? error) + '\n');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
