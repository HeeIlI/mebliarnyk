// node scripts/perf.mjs --generate
// VITE_E2E=1 pnpm build && pnpm preview
// node scripts/perf.mjs http://localhost:4173/
// node scripts/perf.mjs http://localhost:4173/ --apartment-v1 (with Build 2A fixtures and importer)
// HEADLESS_SHELL=1 selects the CI headless shell. Report this separately: it can have a different refresh rate.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';

const fixture = new URL('../fixtures/perf-200.json', import.meta.url);
if (process.argv[2] === '--generate') {
  const source = new URL('../fixtures/v0/demo-room.json', import.meta.url);
  const doc = JSON.parse(await readFile(source, 'utf8'));
  doc.id = 'perf';
  doc.name = 'Зала';
  for (const { position } of Object.values(doc.nodes)) {
    if (position.x) position.x = 16000;
    if (position.y) position.y = 8000;
  }
  doc.furniture = {};
  for (let i = 0; i < 200; i++) {
    const id = 'chair-' + i;
    const position = { x: 400 + (i % 20) * 800, y: 400 + Math.floor(i / 20) * 800 };
    doc.furniture[id] = {
      id,
      kind: 'chair',
      name: 'Стілець ' + (i + 1),
      position,
      rotationDeg: 0,
      widthMm: 450,
      depthMm: 500,
      heightMm: 900,
    };
  }
  const { format } = await import('prettier');
  await writeFile(fixture, await format(JSON.stringify(doc), { parser: 'json', printWidth: 100 }));
  process.exit(0);
}

const apartment = process.argv.includes('--apartment-v1')
  ? JSON.parse(
      await readFile(new URL('../fixtures/v1/apartment-2-levels.json', import.meta.url), 'utf8'),
    )
  : undefined;
const engine = process.env.CHROME_PATH
  ? 'custom'
  : process.env.HEADLESS_SHELL === '1'
    ? 'headless-shell'
    : 'chromium';
const browser = await chromium.launch({
  channel: engine === 'chromium' ? 'chromium' : undefined,
  executablePath: process.env.CHROME_PATH,
  args:
    process.env.SWIFTSHADER === '1'
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [],
});
const viewport = { width: 1440, height: 900 };
const page = await browser.newPage({ viewport });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const button = (name) => page.getByRole('button', { name, exact: true });
const saved = () => expect(page.getByRole('status')).toContainText('Збережено');
const stats = () => page.evaluate(() => window.__sceneStats());
const count = () =>
  page.evaluate(() => Object.keys(window.__mebliarnyk.getDocument().furniture).length);
const report = { cpu: cpus()[0].model, engine, viewport, chromium: browser.version() };

async function load(n) {
  const doc = JSON.parse(await readFile(fixture, 'utf8'));
  const chairs = Object.entries(doc.furniture).slice(0, n);
  if (apartment) {
    const stress = structuredClone(apartment);
    const level = Object.values(stress.levels).find(({ order }) => order === 0);
    assert(level, 'The apartment stress fixture needs a ground floor');
    for (const { position } of Object.values(stress.nodes)) {
      position.x *= 2;
      position.y *= 2;
    }
    stress.furniture = Object.fromEntries(
      chairs.map(([id, { kind, ...chair }], index) => [
        id,
        {
          ...chair,
          categoryId: kind,
          levelId: level.id,
          elevationMm: 0,
          mount: 'floor',
          position: { x: 300 + (index % 20) * 600, y: 300 + Math.floor(index / 20) * 600 },
        },
      ]),
    );
    await importProject(stress);
    return;
  }
  doc.furniture = Object.fromEntries(chairs);
  await importProject(doc);
}

async function importProject(doc) {
  const pending = page.waitForEvent('filechooser');
  await button('Імпорт').click();
  await (
    await pending
  ).setFiles({
    name: 'perf.mebliarnyk.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'mebliarnyk',
        schemaVersion: doc.schemaVersion,
        exportedAt: doc.updatedAt,
        document: doc,
      }),
    ),
  });
  await button('Імпортувати').click();
  await expect.poll(count).toBe(Object.keys(doc.furniture).length);
  await saved();
}

async function verifyApartment() {
  await importProject(apartment);
  const activeLevel = page.getByLabel('Активний поверх');
  const canvas = page.getByTestId('scene3d').locator('canvas');
  await button('2D + 3D').click();
  await page.waitForFunction(() => window.__sceneStats?.().frame > 0);
  const levels = Object.values(apartment.levels).sort((a, b) => a.order - b.order);
  report.apartmentLevels = [];
  for (const level of levels) {
    const before = (await stats()).frame;
    await activeLevel.selectOption(level.id);
    await button('Згори').click();
    await expect.poll(async () => (await stats()).frame).toBeGreaterThan(before);
    const { triangles } = await stats();
    assert(triangles > 0, `The active 3D floor ${level.id} is empty`);
    await button('Перспектива').click();
    if (process.env.V1_SCREENSHOT_DIR) {
      await canvas.screenshot({
        path: join(process.env.V1_SCREENSHOT_DIR, `b1-v1-level-${level.order + 1}.png`),
      });
    }
    report.apartmentLevels.push({ id: level.id, triangles });
  }
  assert.equal(
    new Set(report.apartmentLevels.map(({ triangles }) => triangles)).size,
    levels.length,
  );
  await button('2D').click();
}

// Measure actual submitted frames while dragging with browser pointer events.
// One count per animation frame even when Konva paints multiple layers.
async function sample(x, y, scene) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 8, y + 8, { steps: 4 });
  if (scene) {
    report.orbitDpr = await page
      .getByTestId('scene3d')
      .locator('canvas')
      .evaluate((canvas) => canvas.height / canvas.clientHeight);
  }
  const mark = () =>
    page.evaluate(
      (is3d) => ({
        time: performance.now(),
        frame: is3d ? window.__sceneStats().frame : window.paints,
      }),
      scene,
    );
  const start = await mark();
  const deadline = performance.now() + 3000;
  let i = 0;
  while (performance.now() < deadline) {
    i++;
    await page.mouse.move(x + 48 * Math.sin(i / 12), y + 24 * Math.cos(i / 12));
  }
  const end = await mark();
  await page.mouse.up();
  const fps = ((end.frame - start.frame) * 1e3) / (end.time - start.time);
  assert(fps > 0, 'No frame rendered during drag');
  return Number(fps.toFixed(1));
}

async function orbit() {
  await button('2D + 3D').click();
  const canvas = page.getByTestId('scene3d').locator('canvas');
  await expect(canvas).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => window.__sceneStats?.().frame > 0);
  const { x, y, width, height } = await canvas.boundingBox();
  report.scenePixels = { width, height };
  return sample(x + width / 2, y + height / 2, true);
}

try {
  // Measure the browser frame ceiling on about:blank, with no application code.
  report.blankRafHz = await page.evaluate(async () => {
    let count = 0;
    const started = performance.now();
    while (performance.now() - started < 2000) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      count++;
    }
    return Number(((count * 1e3) / (performance.now() - started)).toFixed(1));
  });
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    let frame = 0,
      painted = -1;
    window.paints = 0;
    function tick() {
      frame++;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (frame !== painted && this.canvas.closest('[data-testid="editor2d"]')) {
        painted = frame;
        window.paints++;
      }
      return clear.apply(this, args);
    };
  });
  await page.goto(process.argv[2] ?? 'http://localhost:4173/');
  await page.waitForFunction(() => window.__mebliarnyk);
  report.renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : (gl?.getParameter(gl.RENDERER) ?? null);
  });
  if (apartment) await verifyApartment();
  await load(50);
  const position = (id) =>
    page.evaluate((key) => window.__mebliarnyk.getDocument().furniture[key].position, id);
  const centre = (id) =>
    page.evaluate(
      (key) =>
        window.__mebliarnyk.worldToScreen(
          window.__mebliarnyk.getDocument().furniture[key].position,
        ),
      id,
    );
  const selectChair = async () => {
    const point = await centre('chair-10');
    await page.mouse.click(point.x, point.y);
  };
  const before = await position('chair-30');
  const chair = await centre('chair-30');
  report.drag50 = await sample(chair.x, chair.y, false);
  assert.notDeepEqual(await position('chair-30'), before);
  await load(21);
  await selectChair();
  report.orbit21 = await orbit();
  const start = await stats();
  for (let i = 0; i < 50; i++) await page.keyboard.press('Control+d');
  await expect.poll(count).toBe(71);
  await expect.poll(async () => (await stats()).frame).toBeGreaterThan(start.frame);
  const peak = await stats();
  for (let i = 0; i < 50; i++) await page.keyboard.press('Control+z');
  await expect.poll(count).toBe(21);
  await expect.poll(async () => (await stats()).frame).toBeGreaterThan(peak.frame);
  await saved();
  const end = await stats();
  report.geometries = [start.geometries, peak.geometries, end.geometries];
  assert.equal(start.geometries, end.geometries, 'Geometry count did not recover');

  await button('2D').click();
  await load(200);
  await page.evaluate(() => {
    const observer = new PerformanceObserver((list) =>
      window.stalls.push(...list.getEntries().map((x) => x.duration)),
    );
    window.stalls = [];
    observer.observe({ type: 'longtask' });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const start = performance.now();
      const req = put.apply(this, args);
      if (this.name === 'projects') {
        window.putMs = performance.now() - start;
        req.addEventListener('success', () => {
          window.writeMs = performance.now() - start;
        });
      }
      return req;
    };
  });
  await selectChair();
  const original = await position('chair-10');
  await page.keyboard.press('ArrowRight');
  assert.notDeepEqual(await position('chair-10'), original);
  await expect.poll(count).toBe(200);
  await saved();
  report.autosave200 = await page.evaluate(() => ({
    syncPutMs: window.putMs,
    requestMs: window.writeMs,
    longTasksMs: window.stalls,
  }));
  assert(Number.isFinite(report.autosave200.syncPutMs), 'No save observed');
  report.orbit200 = await orbit();
  report.triangles200 = (await stats()).triangles;
  assert(
    report.triangles200 > 0 && report.triangles200 <= 600000,
    'Draft triangle budget exceeded',
  );
  assert(report.orbit200 >= 30, 'Draft orbit is below 30 FPS');
  assert.deepEqual(errors, []);
} finally {
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
