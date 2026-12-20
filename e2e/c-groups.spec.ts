import { test, expect } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';
test('edits mounting and duplicates a selection with one undo', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Відкрити приклад').click();
  await button('Імпортувати').click();
  const list = page.getByRole('region', { name: 'Об’єкти на плані' });
  const read = () =>
    page.evaluate(
      () => (window.__mebliarnyk.getDocument() as unknown as ProjectDocument).furniture,
    );
  await list.getByRole('button', { name: /^Диван/ }).click();
  await page.getByText('Додаткові властивості', { exact: true }).click();
  await page.getByLabel('Кріплення', { exact: true }).selectOption('wall');
  expect((await read())['item-1']?.mount).toBe('wall');
  await button('Скасувати дію').click();
  const before = await read();
  expect(before['item-1']?.mount).toBe('floor');
  await list.getByRole('button', { name: /^Стіл\s/ }).click({ modifiers: ['Shift'] });
  await button('Дублювати групу').click();
  expect(Object.keys(await read())).toHaveLength(Object.keys(before).length + 2);
  await button('Скасувати дію').click();
  expect(await read()).toEqual(before);
});
