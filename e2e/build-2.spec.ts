import { routeSampleCatalog } from './fixtures/routeSampleCatalog';
import { expect, test } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

import { readFile } from 'node:fs/promises';

test.use({
  viewport: { width: 1920, height: 1080 },
  reducedMotion: 'reduce',
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`Build 2 manual plan through two levels in ${colorScheme}`, async ({ page }, info) => {
    test.setTimeout(120000);
    info.snapshotSuffix = '';
    await page.emulateMedia({ colorScheme });
    await routeSampleCatalog(page);
    await page.goto('/');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Новий проєкт').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Створити', exact: true }).click();

    const props = page.getByRole('region', { name: 'Властивості' });
    const shot = async (name: string, target = props) => {
      await page.mouse.move(1, 1);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      // Linux native form controls have different metrics. The empty canvas is shared.
      const platform = process.platform === 'linux' && target === props ? '-linux' : '';
      await expect.soft(target).toHaveScreenshot(name + '-' + colorScheme + platform + '.png', {
        animations: 'disabled',
        maxDiffPixelRatio: 0.01,
      });
    };
    await expect(props.getByLabel('Назва документа')).toBeVisible();
    await shot('project');
    await shot('empty', page.getByTestId('editor2d'));
    const chooser = page.waitForEvent('filechooser');
    await button('Завантажити план з картинки').click();
    await (await chooser).setFiles('fixtures/plans/synthetic-01.png');
    await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();

    const readPlan = () =>
      page.evaluate(() => {
        const doc = window.__mebliarnyk.getDocument() as unknown as ProjectDocument;
        return Object.values(doc.underlays);
      });
    const [plan] = await readPlan();
    if (!plan) throw new Error('Expected an uploaded plan');
    expect(plan).toMatchObject({ name: 'synthetic-01.png', widthPx: 400, heightPx: 300 });

    // The upper wall spans 300 pixels between its centreline corners.
    for (const x of [50, 350]) {
      const point = await page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), {
        x: plan.origin.x + x * plan.mmPerPx,
        y: plan.origin.y + 50 * plan.mmPerPx,
      });
      await page.mouse.click(point.x, point.y);
    }
    await page.getByLabel('Реальна довжина, см').fill('600');
    await button('Застосувати').click();
    await expect.poll(async () => (await readPlan())[0]?.mmPerPx).toBeCloseTo(20, 1);
    const calibrated = await readPlan();
    await expect(page.getByText('Збережено', { exact: true }).first()).toBeVisible();
    await page.reload();
    await page.waitForFunction(() => '__mebliarnyk' in window);
    await expect.poll(readPlan).toEqual(calibrated);
    const read = () =>
      page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);
    const screen = (x: number, y: number) =>
      page.evaluate((p) => window.__mebliarnyk.worldToScreen(p), { x, y });
    const click = async (x: number, y: number) => {
      const p = await screen(x, y);
      await page.mouse.click(p.x, p.y);
    };
    const drag = async (x: number, y: number, right: number, bottom: number) => {
      const a = await screen(x, y),
        b = await screen(right, bottom);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await page.mouse.up();
    };
    await page.getByRole('button', { name: /^Підкладка · synthetic/ }).click({ timeout: 4000 });
    await expect(props.getByLabel('Прозорість підкладки, %')).toBeVisible();
    await shot('underlay');

    // Trace the outer perimeter manually until D-6 can supply wall proposals.
    await button('Кімната').click();
    await drag(500, 500, 6500, 4500);
    await props.getByLabel('Тип кімнати').selectOption('bedroom', { timeout: 3500 });
    await props.getByLabel('Матеріал підлоги').selectOption('herringbone-parquet');
    await shot('room');
    await page.keyboard.press('Escape');
    await click(1800, 500);
    const thickness = props.getByLabel('Товщина, см');
    await thickness.fill('18', { timeout: 3500 });
    await thickness.press('Enter');
    expect(Object.values((await read()).walls).some((w) => w.thicknessMm === 180)).toBe(true);
    for (const [key, x, y, kind] of [
      ['KeyD', 3450, 4500, 'door'],
      ['KeyN', 2500, 500, 'window'],
    ] as const) {
      await page.keyboard.press(key);
      await click(x, y);
      await page.keyboard.press('Escape');
      await click(x, y);
      await expect(props.getByLabel('Тип отвору')).toHaveValue(kind);
      await shot(kind);
    }
    await button('Облаштування').click({ timeout: 3500 });
    await button('Каталог').click();
    await page.getByLabel('Пошук товарів').fill('LACK');
    const canvas = page.getByTestId('editor2d');
    const box = await canvas.boundingBox();
    if (!box) throw Error('Missing plan');
    const p = await screen(2500, 2500);
    await page
      .locator('.catalog article')
      .dragTo(canvas, { targetPosition: { x: p.x - box.x, y: p.y - box.y }, timeout: 4000 });
    if (await page.getByLabel('Пошук товарів').isVisible()) await button('Каталог').click();
    await click(2500, 2500);
    await expect(props.getByLabel('Зберігати пропорції')).toBeVisible();
    await shot('furniture');
    await button('Стеля').click();
    await button('Короб').click();
    await drag(1000, 1000, 3500, 2200);
    await page.getByRole('button', { name: /^Зона стелі 1/ }).click({ timeout: 3500 });
    await expect(props.getByLabel('Опускання, см')).toHaveValue('15');
    await shot('zone');
    await page.getByLabel('Світильник').selectOption('lamp-spot');
    for (const x of [1350, 1900, 2450, 3000]) await click(x, 1600);
    const list = page.getByRole('region', { name: 'Об’єкти на плані' });
    await list.getByRole('button', { name: /LACK/ }).click({ timeout: 3500 });
    await list
      .getByRole('button', { name: /Спот/ })
      .first()
      .click({ modifiers: ['Shift'], timeout: 3500 });
    await expect(props).toContainText('Меблі · 2');
    await shot('multi');
    const levels = page.getByLabel('Активний поверх');
    const first = await levels.inputValue();
    await button('Додати поверх').click();
    await page.getByLabel('Копіювати на новий поверх').selectOption('outline');
    await button('Створити поверх').click();
    const second = await levels.inputValue();
    expect(second).not.toBe(first);
    const doc = await read();
    expect(Object.values(doc.walls).filter((w) => w.levelId === second)).toHaveLength(4);
    expect(Object.values(doc.rooms)).toContainEqual(
      expect.objectContaining({
        levelId: first,
        type: 'bedroom',
        floorMaterialId: 'herringbone-parquet',
      }),
    );
    expect(
      Object.values(doc.furniture).filter(
        (f) => f.categoryId === 'lamp-spot' && f.levelId === first,
      ),
    ).toHaveLength(4);
    await levels.selectOption(first);
    await button('3D').click();
    await button('Вигляд 3D').click({ timeout: 15000 });
    for (const label of ['Відчинені', 'Висока']) {
      await button(label).click();
      await expect(button(label)).toHaveAttribute('aria-pressed', 'true');
    }
    await page.keyboard.press('Escape');
    await button('Рендер').click();
    await page.getByRole('dialog').getByRole('combobox').selectOption('1920');
    const download = page.waitForEvent('download');
    await button('Зберегти PNG').click();
    const png = await readFile(await (await download).path());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1920, 1080]);
    await page.reload();
    await page.waitForFunction(() => '__mebliarnyk' in window);
    const content = ({
      levels,
      nodes,
      walls,
      rooms,
      openings,
      furniture,
      ceilingZones,
      underlays,
    }: ProjectDocument) => ({
      levels,
      nodes,
      walls,
      rooms,
      openings,
      furniture,
      ceilingZones,
      underlays,
    });
    const verifyContent = () =>
      expect.poll(async () => content(await read())).toEqual(content(doc));
    await verifyContent();
    // JSON retains a reference to the local image. This is a same-profile round trip.
    const exported = page.waitForEvent('download');
    await button('Експорт').click();
    const path = await (await exported).path();
    await button('Новий проєкт').click();
    await button('Створити').click();
    await expect.poll(async () => (await read()).walls).toEqual({});
    await page.getByLabel('Файл проєкту').setInputFiles(path);
    await button('Імпортувати').click();
    await verifyContent();
  });
}
