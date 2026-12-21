import { test, expect } from '@playwright/test';
import type { ProjectDocument } from '../src/domain';
test('finds an unpriced bed by width and style, then places it with the selected finish', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Каталог', exact: true }).click();
  await page.getByLabel('Пошук товарів').fill('ліжко 160');
  await page.getByLabel('Стиль меблів').selectOption('loft');
  await page.getByRole('button', { name: 'Додати Ліжко 160 см · Лофт', exact: true }).click();
  const items = await page.evaluate(() =>
    Object.values((window.__mebliarnyk.getDocument() as unknown as ProjectDocument).furniture),
  );
  expect(items[0]).toMatchObject({
    widthMm: 1600,
    categoryId: 'bed',
    product: { productId: 'bed-1600-loft' },
  });
  expect(Object.values(items[0]?.materials ?? {})).toContain('metal-black');
  expect(items[0]?.product?.unitPriceMinor).toBeUndefined();
});
test('applies a material to the selected room and undoes it', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Відкрити приклад').click();
  await button('Імпортувати').click();
  await page
    .getByRole('region', { name: 'Об’єкти на плані' })
    .getByRole('button', { name: /^Кухня-вітальня/ })
    .click();
  const read = () =>
    page.evaluate(
      () =>
        Object.values((window.__mebliarnyk.getDocument() as unknown as ProjectDocument).rooms)[0]
          ?.floorMaterialId,
    );
  const before = await read();
  await button('Каталог').click();
  await page.getByLabel('Джерело моделей').selectOption('materials');
  await button('Терацо').click();
  expect(await read()).toBe('terrazzo-tiles');
  await button('Скасувати дію').click();
  expect(await read()).toBe(before);
});

test('finds a retailer bed by sleeping size and places its actual dimensions', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Каталог', exact: true }).click();
  await expect(page.getByText('Знайдено 400', { exact: true })).toBeVisible();
  const stores = page.getByLabel('Магазин');
  for (const retailer of ['BRWMania', 'JYSK', 'Епіцентр', 'МебельОК', 'Світ Матраців']) {
    await stores.selectOption(retailer);
    await expect(page.getByText('Знайдено 80', { exact: true })).toBeVisible();
  }
  await stores.selectOption('Епіцентр');
  await page.getByLabel('Пошук товарів').fill('ліжко 160');
  await page
    .getByRole('button', { name: 'Додати Ліжко Меблі Прогрес Лілі 160×200 см', exact: true })
    .click();
  const items = () =>
    page.evaluate(() =>
      Object.values((window.__mebliarnyk.getDocument() as unknown as ProjectDocument).furniture),
    );
  await expect.poll(items).toMatchObject([
    {
      categoryId: 'bed',
      widthMm: 1775,
      depthMm: 2155,
      heightMm: 1110,
      product: {
        productId: 'epicentr-80783262',
        retailer: 'Епіцентр',
        unitPriceMinor: 2227800,
        currency: 'UAH',
      },
    },
  ]);
});
