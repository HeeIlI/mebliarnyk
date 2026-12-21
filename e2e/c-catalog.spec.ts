/// <reference lib="dom" />
import { routeSampleCatalog } from './fixtures/routeSampleCatalog';
import { test, expect } from '@playwright/test';
import sample from './fixtures/sampleCatalog.json' with { type: 'json' };

test('opens the catalog from the palette and returns focus to the rail', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Каталог', exact: true });
  await trigger.focus();
  await page.keyboard.press('Control+k');
  const input = page.getByLabel('Пошук команд');
  await input.fill('ктлг');
  await expect(page.getByRole('listitem').first()).toContainText('Каталог');
  await input.press('Enter');
  await expect(page.getByLabel('Пошук товарів')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.locator('.catalog')).toHaveCount(0);
});

test('filters 1500 products, reaches the last row by keyboard and drops a snapshot on the plan', async ({
  page,
}) => {
  const rows = Array.from({ length: 1500 }, (_, i) => ({
    ...sample[0],
    id: 'sofa-' + i,
    categoryId: 'sofa',
    name: 'Диван ' + i,
    widthMm: i === 1 ? 2600 : 2200,
  }));
  await page.route('**/catalog/catalog.json', (route) => route.fulfill({ json: rows }));
  await page.goto('/');
  await page.getByTestId('editor2d').waitFor();
  await page.keyboard.press('c');
  const search = page.getByLabel('Пошук товарів');
  await expect(search).toBeVisible();
  await search.fill('  диВАН  ');
  await page.getByLabel('Ширина до, см').fill('250');
  await expect(page.getByText('Знайдено 1499')).toBeVisible();
  const cards = page.locator('.catalog article');
  expect(await cards.count()).toBeLessThan(24);
  await cards.first().getByRole('button').press('End');
  await expect(page.getByRole('button', { name: 'Додати Диван 1499' })).toBeFocused();
  await search.fill('диван 1045');
  await expect(cards).toHaveCount(1);
  const plan = page.getByTestId('editor2d');
  const bounds = await plan.boundingBox();
  if (!bounds) throw Error('Missing plan');
  const levelId = await page.getByLabel('Активний поверх').inputValue();
  const offset = { x: Math.floor(bounds.width * 0.7), y: Math.floor(bounds.height * 0.55) };
  await cards.first().dragTo(plan, { targetPosition: offset });
  const items = () =>
    page.evaluate(() => Object.values(window.__mebliarnyk.getDocument().furniture));
  await expect
    .poll(items)
    .toMatchObject([
      { levelId, widthMm: 2200, product: { productId: 'sofa-1045', unitPriceMinor: 249900 } },
    ]);
  const screen = await page.evaluate(() =>
    window.__mebliarnyk.worldToScreen(
      Object.values(window.__mebliarnyk.getDocument().furniture)[0]?.position as {
        x: number;
        y: number;
      },
    ),
  );
  expect(Math.abs(screen.x - bounds.x - offset.x)).toBeLessThan(2);
  expect(Math.abs(screen.y - bounds.y - offset.y)).toBeLessThan(2);
  await expect(page.getByRole('region', { name: 'Кошторис' })).toContainText(/2\s?499/);
  await page.getByRole('button', { name: 'Скасувати дію' }).click();
  expect(await items()).toHaveLength(0);
});

test('uses the visible centre and asks for the missing measurement before adding a product', async ({
  page,
}) => {
  await routeSampleCatalog(page);
  await page.goto('/');
  await page.getByTestId('editor2d').waitFor();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Каталог').click();
  await button('Додати Низький стелаж BILLY').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('0');
  await dialog.getByRole('button', { name: 'Додати' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(
    await page.evaluate(() => Object.keys(window.__mebliarnyk.getDocument().furniture)),
  ).toHaveLength(0);
  await dialog.getByRole('textbox').fill('120');
  await dialog.getByRole('button', { name: 'Додати' }).click();
  await expect(page.locator('.catalog')).toHaveCount(0);
  const bounds = await page.getByTestId('editor2d').boundingBox();
  if (!bounds) throw Error('Missing plan bounds');
  const item = await page.evaluate(() => {
    const first = Object.values(window.__mebliarnyk.getDocument().furniture)[0];
    return {
      height: first?.heightMm,
      point: window.__mebliarnyk.worldToScreen(first?.position as { x: number; y: number }),
    };
  });
  expect(item.height).toBe(1200);
  expect(Math.abs(item.point.x - bounds.x - bounds.width / 2)).toBeLessThan(1);
  expect(Math.abs(item.point.y - bounds.y - bounds.height / 2)).toBeLessThan(1);
});
