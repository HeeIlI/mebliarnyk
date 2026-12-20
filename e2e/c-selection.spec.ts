/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';

const read = (page: Page) =>
  page.evaluate(() => window.__mebliarnyk.getDocument() as unknown as ProjectDocument);

test('aligns and spaces all selected furniture atomically and guards mixed or locked rows', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Відкрити приклад' }).click();
  await page.getByRole('button', { name: 'Імпортувати' }).click();
  const list = page.getByRole('region', { name: 'Об’єкти на плані' });
  const inspector = page.getByRole('region', { name: 'Властивості' });
  const sofa = list.getByRole('button', { name: /^Диван/ });
  const table = list.getByRole('button', { name: /^Стіл\s/ });
  const chair = list.getByRole('button', { name: /^Стілець/ }).first();
  const shift = { modifiers: ['Shift' as const] };
  await sofa.click();
  await table.click(shift);
  await expect(inspector).toContainText('Меблі · 2');
  await expect(inspector).toContainText('Різні');
  const distribute = inspector.getByRole('button', { name: 'Проміжки по Y' });
  await expect(distribute).toBeDisabled();
  await chair.click(shift);
  await expect(distribute).toBeEnabled();
  const before = (await read(page)).furniture;
  for (const label of [
    'Лівий край',
    'Центр по X',
    'Правий край',
    'Верхній край',
    'Центр по Y',
    'Нижній край',
    'Проміжки по X',
    'Проміжки по Y',
  ]) {
    await inspector.getByRole('button', { name: label, exact: true }).click();
    const after = (await read(page)).furniture;
    expect(after).not.toEqual(before);
    expect(after['item-4']).toEqual(before['item-4']);
    if (label === 'Центр по X') {
      expect(after['item-1']?.position.x).toBe(after['item-2']?.position.x);
      expect(after['item-1']?.position.x).toBe(after['item-3']?.position.x);
    }
    await page.keyboard.press('Control+z');
    expect((await read(page)).furniture).toEqual(before);
  }
  await list.getByRole('button', { name: /^Кухня-вітальня/ }).click(shift);
  await expect(inspector).toContainText('Кімнати · 1');
  await expect(distribute).toBeDisabled();
  await sofa.click();
  await inspector.getByRole('button', { name: 'Заблокувати предмет' }).click();
  await table.click(shift);
  await chair.click(shift);
  await expect(inspector).toContainText('заблоковані');
  await expect(distribute).toBeDisabled();
  await expect(inspector.getByRole('button', { name: 'Лівий край' })).toBeDisabled();
  await page.keyboard.press('Control+z');
  await expect(distribute).toBeEnabled();
  expect((await read(page)).furniture).toEqual(before);
});

test('edits the selected underlay, rejects out-of-range transparency and restores one change per undo', async ({
  page,
}) => {
  await page.goto('/');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    return canvas.toDataURL().split(',')[1] ?? '';
  });
  await page.locator('input[accept*="image/png"]').setInputFiles({
    name: 'test-plan.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Підкладка · test-plan/ }).click();
  const inspect = page.getByRole('region', { name: 'Властивості' });
  const value = inspect.getByLabel('Прозорість підкладки, %');
  const underlay = async () => Object.values((await read(page)).underlays)[0];
  const original = await underlay();
  await expect(inspect).toContainText('10 мм/пкс');
  await expect(value).toHaveValue('35');
  await value.fill('96');
  await value.press('Enter');
  await expect(inspect.getByRole('alert')).toContainText('95');
  expect(await underlay()).toEqual(original);
  await value.fill('20');
  await value.press('Enter');
  expect((await underlay())?.opacity).toBe(0.8);
  await inspect.getByRole('checkbox', { name: 'Видима на плані' }).uncheck();
  await inspect.getByRole('checkbox', { name: 'Заблоковано' }).check();
  expect(await underlay()).toMatchObject({ visible: false, locked: true });
  await expect(value).toBeDisabled();
  await page.keyboard.press('Control+z');
  await expect(value).toBeEnabled();
  expect(await underlay()).toMatchObject({ visible: false, locked: false, opacity: 0.8 });
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await underlay()).toEqual(original);
});
