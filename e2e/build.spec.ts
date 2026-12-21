/// <reference lib="dom" />
import { routeSampleCatalog } from './fixtures/routeSampleCatalog';
import { test as base, expect, type Page } from '@playwright/test';

type XY = { x: number; y: number };
type Hook = {
  worldToScreen(point: XY): XY;
  getDocument(): Record<'nodes' | 'rooms' | 'furniture', Record<string, Record<string, unknown>>>;
};

declare global {
  interface Window {
    __mebliarnyk: Hook;
    __sceneStats?: () => { frame: number; geometries: number };
  }
}

const test = base.extend<{ noErrors: void }>({
  noErrors: [
    async ({ page, context }, use) => {
      const errors: string[] = [];
      const watch = (tab: Page) => {
        tab.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });
        tab.on('pageerror', (error) => errors.push(error.message));
      };
      watch(page);
      context.on('page', watch);
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = (page: Page) => expect(page.getByRole('status')).toContainText('Збережено');
const snapshot = (page: Page) => page.evaluate(() => window.__mebliarnyk.getDocument());
const items = async (page: Page) => Object.values((await snapshot(page)).furniture);
const screenPoint = (page: Page, point: XY) =>
  page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), point);

async function ready(page: Page) {
  await expect(page.getByTestId('editor2d').locator('canvas').first()).toBeVisible();
  await page.waitForFunction(() => '__mebliarnyk' in window);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await ready(page);
});

async function drag(page: Page, start: XY, end: XY, cancel = false) {
  const from = await screenPoint(page, start);
  const to = await screenPoint(page, end);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  if (cancel) await page.keyboard.press('Escape');
  await page.mouse.up();
}

async function createRoom(page: Page) {
  await button(page, 'Кімната').click();
  await drag(page, { x: 3600, y: 4200 }, { x: 0, y: 0 });
  const doc = await snapshot(page);
  expect(Object.values(doc.nodes).map((n) => n.position)).toEqual(
    expect.arrayContaining([
      { x: 0, y: 0 },
      { x: 3600, y: 0 },
      { x: 3600, y: 4200 },
      { x: 0, y: 4200 },
    ]),
  );
  expect(Object.keys(doc.rooms)).toHaveLength(1);
}

async function sofa(page: Page) {
  await button(page, 'Диван').click();
  await expect(page.getByLabel('Ширина, см')).toHaveValue('220');
  expect(await items(page)).toMatchObject([{ categoryId: 'sofa', widthMm: 2200 }]);
}

async function editWidth(page: Page) {
  const field = page.getByLabel('Ширина, см');
  await field.fill('200');
  await field.press('Enter');
  await expect.poll(() => items(page)).toMatchObject([{ widthMm: 2000 }]);
}

const frame = (page: Page) => page.evaluate(() => window.__sceneStats?.().frame ?? 0);
async function topView(page: Page) {
  const last = await frame(page);
  await button(page, 'Згори').click();
  await expect.poll(() => frame(page), { timeout: 15000 }).toBeGreaterThan(last);
}
async function checkScene(page: Page) {
  await button(page, '2D + 3D').click();
  const scene = page.getByTestId('scene3d').locator('canvas');
  await expect(scene.or(page.getByText('3D недоступне на цьому пристрої'))).toBeVisible({
    timeout: 15000,
  });
  if (await scene.isVisible()) {
    await expect.poll(() => frame(page), { timeout: 15000 }).toBeGreaterThan(0);
  }
}

async function moveAndUndo(page: Page) {
  await button(page, 'Вибір').click();
  const before = await items(page);
  const start = before[0]?.position as XY;
  const end = { x: start.x + 400, y: start.y + 600 };
  await drag(page, start, end);
  await expect.poll(() => items(page)).toMatchObject([{ position: end }]);
  await button(page, 'Скасувати дію').click();
  expect(await items(page)).toEqual(before);
  await button(page, 'Повторити дію').click();
  expect(await items(page)).toMatchObject([{ position: end }]);
}

async function addProduct(page: Page) {
  await routeSampleCatalog(page);
  await button(page, 'Каталог').click();
  await page
    .locator('.catalog')
    .getByRole('button', { name: /Додати .+/ })
    .first()
    .click();
  expect(await items(page)).toHaveLength(2);
  expect(await items(page)).toContainEqual(
    expect.objectContaining({
      product: expect.objectContaining({ unitPriceMinor: 249900, currency: 'UAH' }),
    }),
  );
  await expect(page.getByText(/Сума неповна/)).toBeVisible();
  await expect(page.getByText(/Ціна невідома/i).first()).toBeVisible();
  await expect(page.getByText(/2\s?499(?:[,.]00)?\s*(?:грн|₴)/).first()).toBeVisible();
}

async function reload(page: Page) {
  await saved(page);
  const doc = await snapshot(page);
  await page.reload();
  await ready(page);
  await expect.poll(() => snapshot(page)).toEqual(doc);
}

test('draw a room upward, resize sofa, render 3D and restore from IndexedDB', async ({ page }) => {
  await createRoom(page);
  await sofa(page);
  await editWidth(page);
  await checkScene(page);
  await reload(page);
  expect(await items(page)).toMatchObject([{ widthMm: 2000 }]);
});

test('cancel a drag, then move with a single undo and redo', async ({ page }) => {
  await createRoom(page);
  await sofa(page);
  const before = await items(page);
  await drag(page, before[0]?.position as XY, { x: 1400, y: 1300 }, true);
  expect(await items(page)).toEqual(before);
  await moveAndUndo(page);
});

test('include priced products but label unknown prices separately', async ({ page }) => {
  await sofa(page);
  await addProduct(page);
});

test('complete workflow through file download, replacement and import', async ({ page }) => {
  await createRoom(page);
  await sofa(page);
  await editWidth(page);
  await checkScene(page);
  await moveAndUndo(page);
  await addProduct(page);
  await reload(page);
  const before = await snapshot(page);
  const pending = page.waitForEvent('download');
  await button(page, 'Експорт').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/-\d{4}-\d\d-\d\d\.mebliarnyk\.json$/);
  await button(page, 'Новий проєкт').click();
  await button(page, 'Створити').click();
  expect(await items(page)).toEqual([]);
  await page.getByLabel('Файл проєкту').setInputFiles(await download.path());
  await button(page, 'Імпортувати').click();
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(button(page, 'Скасувати дію')).toBeDisabled();
  await reload(page);
});

test('corrupted stored project starts safely and is retained in quarantine', async ({ page }) => {
  await sofa(page);
  await saved(page);
  const raw = '{broken';
  await page.evaluate(
    (broken) =>
      new Promise<void>((resolve, reject) => {
        const db = indexedDB.open('mebliarnyk');
        db.onerror = () => reject(new Error('Could not open the project database'));
        db.onsuccess = () => {
          const tx = db.result.transaction('projects', 'readwrite');
          const table = tx.objectStore('projects');
          const cursor = table.openCursor();
          cursor.onsuccess = () => {
            const current = cursor.result;
            if (!current) {
              tx.abort();
              return;
            }
            current.update({ ...(current.value as Record<string, unknown>), doc: broken });
          };
          tx.onabort = () => reject(new Error('Failed to modify the saved project'));
          tx.oncomplete = () => {
            db.result.close();
            resolve();
          };
        };
      }),
    raw,
  );
  await saved(page);
  await page.reload();
  await ready(page);
  await expect(page.getByText(/Попередній проєкт пошкоджено/)).toBeVisible();
  expect(await items(page)).toEqual([]);
  const quarantined = await page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const db = indexedDB.open('mebliarnyk');
        db.onerror = () => reject(new Error('Could not open the project database'));
        db.onsuccess = () => {
          const all = db.result
            .transaction('projects_corrupt')
            .objectStore('projects_corrupt')
            .getAll();
          all.onsuccess = () => {
            db.result.close();
            resolve(all.result);
          };
          all.onerror = () => reject(new Error('Failed to read quarantine records'));
        };
      }),
  );
  expect(JSON.stringify(quarantined)).toContain(raw);
});

test('keyboard insertion, nudges, one undo, redo, rotate, duplicate and delete', async ({
  page,
}) => {
  const add = button(page, 'Диван');
  await add.focus();
  await add.press('Enter');
  const original = await items(page);
  expect(original).toHaveLength(1);
  const position = original[0]?.position as XY;
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  expect(await items(page)).toMatchObject([
    { position: { x: position.x + 10, y: position.y + 100 } },
  ]);
  await page.keyboard.press('Control+z');
  expect(await items(page)).toEqual(original);
  await page.keyboard.press('Control+y');
  await page.keyboard.press('r');
  expect(await items(page)).toMatchObject([{ rotationDeg: 15 }]);
  await page.keyboard.press('Control+d');
  expect(await items(page)).toHaveLength(2);
  await page.keyboard.press('Delete');
  expect(await items(page)).toHaveLength(1);
});

test('second tab warns about concurrent editing', async ({ page, context }) => {
  await sofa(page);
  await saved(page);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByText(/Проєкт відкрито в іншій вкладці/)).toBeVisible();
  await expect(button(other, 'Перезавантажити')).toBeVisible();
});

test('WebGL is unavailable: the fallback leaves 2D editing operational', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')
      ?.value as typeof HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, options?: unknown) {
        if (kind.includes('webgl')) return null;
        return original.call(this, kind, options);
      },
    });
  });
  await page.goto('/');
  await ready(page);
  await button(page, '2D + 3D').click();
  await expect(page.getByText('3D недоступне на цьому пристрої')).toBeVisible();
  await expect(button(page, 'Спробувати ще раз')).toBeVisible();
  await createRoom(page);
  await sofa(page);
  await editWidth(page);
});

test('missing IndexedDB leaves a visible warning and export works', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
  await page.goto('/');
  await ready(page);
  await expect(page.getByRole('status')).toContainText('Збереження недоступне');
  await sofa(page);
  const pending = page.waitForEvent('download');
  await button(page, 'Експорт').click();
  expect((await pending).suggestedFilename()).toMatch(/\.mebliarnyk\.json$/);
  await expect(page.getByRole('status')).toContainText('Збереження недоступне');
});

test('reject overlapping rooms, allow touching ones and undo a deletion', async ({ page }) => {
  const room = button(page, 'Кімната');
  await room.click();
  await drag(page, { x: 0, y: 0 }, { x: 1800, y: 2200 });
  await room.click();
  await drag(page, { x: 1500, y: 1200 }, { x: 3600, y: 2200 });
  expect(Object.keys((await snapshot(page)).rooms)).toHaveLength(1);
  await expect(page.getByText(/Кімнати не можуть перекриватися/)).toBeVisible();
  await room.click();
  await drag(page, { x: 1800, y: 0 }, { x: 3600, y: 2200 });
  const rooms = (await snapshot(page)).rooms;
  expect(Object.keys(rooms)).toHaveLength(2);
  await button(page, 'Видалити кімнату').click();
  expect(Object.keys((await snapshot(page)).rooms)).toHaveLength(1);
  await button(page, 'Скасувати дію').click();
  expect((await snapshot(page)).rooms).toEqual(rooms);
});

test('3D camera orbit does not select, clicking the sofa exposes editable dimensions', async ({
  page,
}) => {
  await createRoom(page);
  await sofa(page);
  await page.keyboard.press('Escape');
  await checkScene(page);
  const scene = page.getByTestId('scene3d').locator('canvas');
  if (!(await scene.isVisible())) {
    await expect(page.getByText('3D недоступне на цьому пристрої')).toBeVisible();
    return;
  }
  const width = page.getByLabel('Ширина, см');
  await topView(page);
  const bounds = await scene.boundingBox();
  if (!bounds) throw new Error('3D canvas has no visible area');
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 24, y + 10, { steps: 6 });
  await page.mouse.up();
  await expect(width).toHaveCount(0);
  await topView(page);
  await page.mouse.click(x, y);
  await expect(width).toHaveValue('220');
  await editWidth(page);
  const supported = await scene.evaluate((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw new Error('Expected a canvas');
    const ext = node.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    return Boolean(ext);
  });
  if (supported) {
    await expect(page.getByText('3D недоступне на цьому пристрої')).toBeVisible();
    await button(page, 'Спробувати ще раз').click();
    await expect.poll(() => frame(page), { timeout: 15000 }).toBeGreaterThan(0);
  }
  await button(page, '2D').click();
  await expect(width).toHaveValue('200');
});

test('desktop host: cancel export keeps project, close waits for pending save', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const view = new EventTarget();
    const messages: unknown[] = [];
    if (!('chrome' in window)) Object.assign(window, { chrome: {} });
    const host = Reflect.get(window, 'chrome') as object;
    Object.assign(host, {
      webview: Object.assign(view, {
        postMessage(message: { type: string; id?: string }) {
          if (message.type === 'export' || message.type === 'close') messages.push(message);
          if (message.type === 'export')
            view.dispatchEvent(
              new MessageEvent('message', { data: { id: message.id, saved: false } }),
            );
        },
      }),
    });
    Object.assign(window, {
      hostMessages: messages,
      requestAppClose: () =>
        view.dispatchEvent(
          new MessageEvent('message', { data: { type: 'close', id: 'close-test' } }),
        ),
    });
  });
  await page.goto('/');
  await ready(page);
  await sofa(page);
  const doc = await snapshot(page);
  await button(page, 'Новий проєкт').click();
  await button(page, 'Експортувати і створити').click();
  const messages = () => page.evaluate(() => Reflect.get(window, 'hostMessages') as unknown[]);
  await expect.poll(messages).toMatchObject([{ type: 'export' }]);
  await expect(page.getByRole('dialog')).toBeVisible();
  await button(page, 'Скасувати').click();
  expect(await snapshot(page)).toEqual(doc);
  await editWidth(page);
  await page.getByLabel('Назва проєкту').fill('Перед закриттям');
  await page.evaluate(() => (Reflect.get(window, 'requestAppClose') as () => void)());
  await expect
    .poll(messages)
    .toMatchObject([{ type: 'export' }, { type: 'close', id: 'close-test', saved: true }]);
  await reload(page);
  await expect(page.getByLabel('Назва проєкту')).toHaveValue('Перед закриттям');
  expect(await items(page)).toMatchObject([{ widthMm: 2000 }]);
});

test('closing dialogs restores keyboard focus to the control that opened them', async ({
  page,
}) => {
  const start = button(page, 'Новий проєкт');
  await start.click();
  await button(page, 'Скасувати').click();
  await expect(start).toBeFocused();
  const help = button(page, 'Гарячі клавіші');
  await help.click();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
});

test('malformed import does not replace work or erase undo', async ({ page }) => {
  await sofa(page);
  const before = await snapshot(page);
  await page.getByLabel('Файл проєкту').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{bad'),
  });
  await expect(page.getByText(/Неправильний формат JSON/)).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
  await button(page, 'Скасувати дію').click();
  expect(await items(page)).toHaveLength(0);
});
