/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';
import type { Point, ProjectDocument } from '../src/domain';

type Plan = {
  worldToScreen(point: Point): Point;
  getDocument(): ProjectDocument;
};

async function click(page: Page, x: number, y: number) {
  const p = await page.evaluate(
    (point) => (window.__mebliarnyk as unknown as Plan).worldToScreen(point),
    { x, y },
  );
  await page.mouse.click(p.x, p.y);
}

const openings = (page: Page) =>
  page.evaluate(() =>
    Object.values((window.__mebliarnyk as unknown as Plan).getDocument().openings),
  );

test('edits a selected door from both ends and rejects bad clearances without undo history', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => '__mebliarnyk' in window);
  await page.keyboard.press('KeyW');
  for (const [x, y] of [
    [0, 0],
    [4000, 0],
    [4000, 3000],
    [0, 3000],
    [0, 0],
  ] as const)
    await click(page, x, y);
  await page.keyboard.press('KeyD');
  await click(page, 2000, 0);
  await page.keyboard.press('Escape');
  await click(page, 2000, 0);
  const props = page.getByRole('region', { name: 'Властивості' });
  const field = (name: string) => props.getByLabel(name, { exact: true });
  async function edit(label: string, value: string) {
    await field(label).fill(value);
    await field(label).press('Enter');
  }
  const start = 'Від початку, см';
  const end = 'Від кінця, см';
  await expect(field(start)).toHaveValue('160');
  await edit('Ширина, см', '900 мм');
  await expect(field(end)).toHaveValue('150');
  await edit(start, '1,5 м');
  await expect(field(end)).toHaveValue('160');
  await edit(end, '80');
  await expect(field(start)).toHaveValue('230');
  const modified = await openings(page);
  expect(modified).toMatchObject([{ widthMm: 900, offsetMm: 2300 }]);
  await edit(end, '0');
  await expect(field(end)).toHaveAttribute('aria-invalid', 'true');
  await expect(props.getByRole('alert')).toContainText('відступів');
  expect(await openings(page)).toEqual(modified);
  await field(end).press('Escape');
  await page.keyboard.press('Control+z');
  expect(await openings(page)).toMatchObject([{ widthMm: 900, offsetMm: 1500 }]);
  await field('Петлі').selectOption('end');
  await field('Відчинення').selectOption('neg');
  expect(await openings(page)).toMatchObject([{ door: { hinge: 'end', opensTo: 'neg' } }]);
  await field('Полотно дверей').selectOption('sliding');
  await expect(field('Петлі')).toHaveCount(0);
  await expect(field('Відчинення')).toHaveCount(0);
  await field('Полотно дверей').blur();

  await page.keyboard.press('KeyN');
  await click(page, 850, 0);
  await page.keyboard.press('Escape');
  await click(page, 850, 0);
  await expect(field('Підвіконня, см')).toHaveValue('85');
  await edit('Підвіконня, см', '0');
  await field('Конструкція вікна').selectOption('tilt-turn');
  await field('Секції').selectOption('3');
  const before = await openings(page);
  expect(before.find((item) => item.kind === 'window')).toMatchObject({
    sillMm: 0,
    window: { type: 'tilt-turn', sections: 3 },
  });
  await edit(start, '100');
  await expect(props.getByRole('alert')).toHaveText('На цьому місці вже є інший отвір.');
  expect(await openings(page)).toEqual(before);
  await field(start).press('Escape');
  await edit('Висота, см', '4 м');
  await expect(props.getByRole('alert')).toContainText('не вміщується');
  expect(await openings(page)).toEqual(before);
  await field('Висота, см').press('Escape');
  await field('Тип отвору').selectOption('passage');
  await expect(field('Підвіконня, см')).toHaveCount(0);
  await expect(field('Секції')).toHaveCount(0);
  expect((await openings(page)).some((item) => item.kind === 'passage')).toBe(true);
  await page.getByRole('button', { name: 'Скасувати дію' }).click();
  expect(await openings(page)).toEqual(before);
});
