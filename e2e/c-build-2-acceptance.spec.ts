import { readFile, writeFile } from 'node:fs/promises';
import { chromium, expect, test, type Page } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

const read = (page: Page) =>
  page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function exportProject(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, 'Експорт').click();
  const path = await (await download).path();
  const text = await readFile(path, 'utf8');
  return { path, data: JSON.parse(text) as unknown };
}

test('completes the Build 2 workflow in section 7', async ({ browser, baseURL }, info) => {
  test.setTimeout(120000);
  const start = () =>
    chromium.launchPersistentContext(info.outputPath('profile'), {
      baseURL,
      viewport: { width: 1920, height: 1080 },
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  let context = await start();
  try {
    let page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto('/');
    await button(page, 'Новий проєкт').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Створити', exact: true }).click();
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);
    // Start the project in a fresh tab, then close the initial empty workspace.
    await page
      .getByRole('button', { name: /^Закрити вкладку / })
      .first()
      .click();
    await expect(tabs).toHaveCount(1);
    await button(page, 'Завантажити план з картинки').click();
    const path = 'fixtures/plans/synthetic-01.png';
    const png = await readFile(path, 'base64');
    await page.locator('input[accept*="image/png"]').setInputFiles(path);
    await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();
    const screen = (x: number, y: number) =>
      page.evaluate((point) => window.__mebliarnyk.worldToScreen(point), { x, y });
    for (const x of [500, 3500]) {
      const point = await screen(x, 500);
      await page.mouse.click(point.x, point.y);
    }
    await page.getByLabel('Реальна довжина, см').fill('600');
    await button(page, 'Застосувати').click();
    await button(page, 'Розпізнати план').click();
    const recognition = page.getByRole('dialog', { name: 'Розпізнавання плану' });
    await expect(recognition.getByRole('img')).toBeVisible();
    await recognition.getByRole('slider').fill('0');
    const doors = recognition.getByRole('checkbox', { name: /^Двері/ });
    await expect(doors).toHaveAccessibleName('Двері (2)');
    await doors.uncheck();
    await recognition.getByRole('button', { name: 'Застосувати' }).click();
    await expect(recognition).toBeHidden();
    const recognized = await read(page);
    // Applying the proposal splits the exterior axes at the partition's two T-junctions.
    expect(Object.keys(recognized.walls)).toHaveLength(7);
    expect(Object.keys(recognized.rooms)).toHaveLength(2);
    expect(recognized.openings).toEqual({});
    const click = async (x: number, y: number, mouseButton: 'left' | 'right' = 'left') => {
      const point = await screen(x, y);
      await page.mouse.click(point.x, point.y, { button: mouseButton });
    };
    const props = page.getByRole('region', { name: 'Властивості' });
    await click(1800, 500);
    const thickness = props.getByLabel('Товщина, см');
    await thickness.fill('18');
    await thickness.press('Enter');
    expect(
      Object.values((await read(page)).walls).filter((wall) => wall.thicknessMm === 180),
    ).toHaveLength(1);
    for (const [key, x, y, kind] of [
      ['KeyD', 3100, 4500, 'door'],
      ['KeyN', 3400, 500, 'window'],
    ] as const) {
      await page.keyboard.press(key);
      await click(x, y);
      await page.keyboard.press('Escape');
      await click(x, y);
      await expect(props.getByLabel('Тип отвору')).toHaveValue(kind);
    }
    for (const [x, type] of [
      [3000, 'bedroom'],
      [5800, 'office'],
    ] as const) {
      await click(x, 3000);
      await props.getByLabel('Тип кімнати').selectOption(type);
      await props.getByLabel('Матеріал підлоги').selectOption('herringbone-parquet');
    }
    expect(Object.values((await read(page)).rooms)).toEqual(
      expect.arrayContaining(
        ['bedroom', 'office'].map((type) =>
          expect.objectContaining({ type, floorMaterialId: 'herringbone-parquet' }),
        ),
      ),
    );

    await button(page, 'Облаштування').click();
    await button(page, 'Каталог').click();
    await page.getByLabel('Магазин').selectOption('Епіцентр');
    await page.getByLabel('Пошук товарів').fill('ліжко 160');
    const card = page.locator('.catalog article').filter({
      has: button(page, 'Додати Ліжко Меблі Прогрес Лілі 160×200 см'),
    });
    const plan = page.getByTestId('editor2d');
    const bounds = await plan.boundingBox();
    if (!bounds) throw new Error('Missing plan bounds');
    const point = await screen(2800, 2600);
    await card.dragTo(plan, {
      targetPosition: { x: point.x - bounds.x, y: point.y - bounds.y },
    });
    await expect
      .poll(async () => Object.values((await read(page)).furniture))
      .toMatchObject([
        {
          categoryId: 'bed',
          widthMm: 1775,
          depthMm: 2155,
          product: {
            productId: 'epicentr-80783262',
            unitPriceMinor: 2227800,
            currency: 'UAH',
          },
        },
      ]);
    if (await page.getByLabel('Пошук товарів').isVisible()) await button(page, 'Каталог').click();
    await expect(page.getByRole('region', { name: 'Кошторис' })).toContainText(/22\s?278/);
    const [bed] = Object.values((await read(page)).furniture);
    if (!bed) throw Error('Missing bed');
    await click(bed.position.x, bed.position.y, 'right');
    await button(page, 'До стіни').click();
    const placed = (await read(page)).furniture[bed.id];
    expect(placed?.rotationDeg).toBe(0);
    expect(placed?.position.y).not.toBe(bed.position.y);
    expect(placed?.position.y).toBeCloseTo(500 + (180 + bed.depthMm) / 2, -1);

    await button(page, 'Стеля').click();
    await button(page, 'Короб').click();
    const startZone = await screen(1500, 3400);
    const endZone = await screen(4000, 4250);
    await page.mouse.move(startZone.x, startZone.y);
    await page.mouse.down();
    await page.mouse.move(endZone.x, endZone.y, { steps: 6 });
    await page.mouse.up();
    await page.getByRole('button', { name: /^Зона стелі 1/ }).click();
    await expect(props.getByLabel('Опускання, см')).toHaveValue('15');
    await page.getByLabel('Світильник').selectOption('lamp-spot');
    for (const x of [1900, 2500, 3100, 3700]) await click(x, 4000);
    expect(
      Object.values((await read(page)).furniture).filter((f) => f.categoryId === 'lamp-spot'),
    ).toHaveLength(4);

    const levels = page.getByLabel('Активний поверх');
    const first = await levels.inputValue();
    await button(page, 'Додати поверх').click();
    await page.getByLabel('Копіювати на новий поверх').selectOption('outline');
    await button(page, 'Створити поверх').click();
    const second = await levels.inputValue();
    expect(second).not.toBe(first);
    expect(
      Object.values((await read(page)).walls).filter((w) => w.levelId === second),
    ).toHaveLength(6);
    await levels.selectOption(first);
    await button(page, '3D').click();
    await page.waitForFunction(
      () => window.__sceneReview?.inspect().ready && window.__sceneStats?.().frame,
    );
    await button(page, 'Вигляд 3D').click();
    for (const label of ['Повні', 'Відчинені', 'Висока']) {
      await button(page, label).click();
      await expect(button(page, label)).toHaveAttribute('aria-pressed', 'true');
    }
    await page.keyboard.press('Escape');
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.__sceneReview?.inspect().doorAngles.some((angle) => Math.abs(angle) > 0.1),
        ),
      )
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => window.__sceneReview?.inspect().shadowMaps))
      .toBeGreaterThan(0);
    await page.evaluate(() => window.__sceneReview?.view('inside'));
    await expect
      .poll(() => page.evaluate(() => window.__sceneReview?.inspect().ceilings))
      .toBeGreaterThan(0);
    await button(page, 'Рендер').click();
    await page.getByRole('dialog').getByRole('combobox').selectOption('1920');
    // Full HD software rendering on CI can exceed the timeout for ordinary UI actions.
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 45000 }),
      button(page, 'Зберегти PNG').click(),
    ]);
    const render = await readFile(await download.path());
    expect(render.subarray(1, 4).toString()).toBe('PNG');
    expect([render.readUInt32BE(16), render.readUInt32BE(20)]).toEqual([1920, 1080]);
    await writeFile(info.outputPath('render.png'), render);
    await info.attach('build-2-render', { body: render, contentType: 'image/png' });
    await info.attach('build-2-interior', {
      body: await page.getByTestId('scene3d').screenshot({ path: info.outputPath('interior.png') }),
      contentType: 'image/png',
    });
    await button(page, '2D').click();
    const original = await read(page);
    const item = original.furniture[bed.id];
    const [underlay] = Object.values(original.underlays);
    if (!item || !underlay) throw new Error('Missing product or underlay');

    await tabs.first().click({ button: 'right' });
    await button(page, 'Дублювати як варіант').click();
    await expect(tabs).toHaveCount(2);
    await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
    const variant = await read(page);
    expect(variant.id).not.toBe(original.id);
    expect(variant.furniture).toEqual(original.furniture);
    const objects = page.getByRole('region', { name: 'Об’єкти на плані' });
    await objects.getByRole('button', { name: /Ліжко Меблі Прогрес Лілі/ }).click();
    await page.keyboard.press('Delete');
    const { [item.id]: _deleted, ...variantFurniture } = original.furniture;
    await expect.poll(async () => (await read(page)).furniture).toEqual(variantFurniture);
    await tabs.first().click();
    await expect
      .poll(() => read(page))
      .toMatchObject({ id: original.id, furniture: { [item.id]: item } });
    await expect(page.getByRole('status').filter({ hasText: 'Збережено' })).toBeVisible();
    await context.close();
    context = await start();
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto('/');
    const restoredTabs = page.getByRole('tab');
    await expect(restoredTabs).toHaveCount(2);
    await expect(restoredTabs.first()).toHaveAttribute('aria-selected', 'true');
    const tabStrip = page.getByRole('tablist');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await info.attach('build-2-tabs-' + colorScheme, {
        body: await tabStrip.screenshot({
          animations: 'disabled',
          path: info.outputPath('tabs-' + colorScheme + '.png'),
        }),
        contentType: 'image/png',
      });
    }
    await restoredTabs.last().click();
    await page.waitForFunction(() => '__mebliarnyk' in window);
    await expect.poll(async () => (await read(page)).id).toBe(variant.id);
    expect((await read(page)).furniture).toEqual(variantFurniture);
    await restoredTabs.first().click();
    await expect
      .poll(() => read(page))
      .toMatchObject({ id: original.id, furniture: original.furniture });

    const exported = await exportProject(page);
    const assets = { [underlay.blobId]: { mime: 'image/png', dataBase64: png } };
    expect(exported.data).toMatchObject({ assets });

    const clean = await browser.newContext({ baseURL });
    try {
      const imported = await clean.newPage();
      await imported.goto('/');
      await imported.getByLabel('Файл проєкту').setInputFiles(exported.path);
      await button(imported, 'Імпортувати').click();
      await expect(imported.getByRole('tab')).toHaveCount(2);
      await imported.waitForFunction(() => '__mebliarnyk' in window);
      await expect.poll(() => read(imported)).toEqual(original);
      expect((await exportProject(imported)).data).toMatchObject({ assets });
    } finally {
      await clean.close();
    }
  } finally {
    await context.close();
  }
});
