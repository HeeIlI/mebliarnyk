/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';
import sample from '../public/catalog/catalog.json' with { type: 'json' };

const items = (page: Page) =>
  page.evaluate(() => Object.values(window.__mebliarnyk.getDocument().furniture));

async function edit(page: Page, label: string, value: string) {
  const input = page.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.press('Enter');
}

test('resizes furniture proportionally with one undo, rotates and validates signed coordinates', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('editor2d').waitFor();
  await page.getByRole('button', { name: 'Диван', exact: true }).click();
  const before = await items(page);
  const ratios = page.getByLabel('Зберігати пропорції');
  await expect(ratios).toBeVisible();
  await ratios.check();
  await edit(page, 'Ширина, см', '110');
  expect(await items(page)).toMatchObject([{ widthMm: 1100, depthMm: 475, heightMm: 425 }]);
  await page.keyboard.press('Control+z');
  expect(await items(page)).toEqual(before);
  await edit(page, 'Глибина, см', '2000');
  await expect(page.getByRole('alert')).toContainText('пропорц');
  expect(await items(page)).toEqual(before);
  await page.getByLabel('Глибина, см').press('Escape');
  await edit(page, 'X, см', '-12,5');
  await edit(page, 'Y, см', '0');
  expect(await items(page)).toMatchObject([{ position: { x: -125, y: 0 } }]);
  await edit(page, 'X, см', '1001 м');
  await expect(page.getByLabel('X, см')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('X, см').press('Escape');
  const left = page.getByRole('button', { name: 'Повернути на −90°' });
  await left.click();
  await expect(page.getByLabel('Поворот, °')).toHaveValue('270');
  await page.getByRole('button', { name: 'Повернути на +90°' }).click();
  await expect(page.getByLabel('Поворот, °')).toHaveValue('0');
  await page.getByRole('button', { name: 'Заблокувати предмет' }).click();
  await expect(left).toBeDisabled();
  await expect(ratios).toBeDisabled();
  await expect(page.getByLabel('X, см')).toBeDisabled();
  await page.getByRole('button', { name: 'Розблокувати предмет' }).click();
  await page.getByRole('button', { name: 'Знайти схожі за розміром' }).click();
  await expect(page.getByLabel('Ширина до, см')).toHaveValue('220');
  await expect(page.getByLabel('Глибина до, см')).toBeVisible();
  await expect(page.getByLabel('Глибина до, см')).toHaveValue('95');
  await expect(page.getByLabel('Висота до, см')).toHaveValue('85');
});

test('replaces a product from the inspector and adjusts its budget without adding furniture', async ({
  page,
}) => {
  if (!sample[0]) throw new Error('Missing test product');
  const replacement = { ...sample[0], categoryId: 'table', name: 'Стіл для кабінету' };
  await page.route('**/catalog/catalog.json', (route) => route.fulfill({ json: [replacement] }));
  await page.goto('/');
  await page.getByTestId('editor2d').waitFor();
  await page.getByRole('button', { name: 'Стіл', exact: true }).click();
  const original = await items(page);
  const props = page.getByRole('region', { name: 'Властивості' });
  await expect(props.getByRole('button', { name: 'Замінити товар' })).toBeVisible();
  await props.getByRole('button', { name: 'Замінити товар' }).click();
  await props.getByRole('button', { name: 'Замінити', exact: true }).click();
  const updated = await items(page);
  expect(updated).toMatchObject([
    {
      id: original[0]?.id,
      position: original[0]?.position,
      name: replacement.name,
      widthMm: 800,
      product: { quantity: 1, retailer: 'IKEA', unitPriceMinor: 249900 },
    },
  ]);
  await expect(props).toContainText('IKEA');
  await expect(props.getByRole('link')).toHaveAttribute('href', replacement.productUrl);
  await expect(props.getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer');
  await edit(page, 'Кількість, шт.', '3');
  await expect(page.getByRole('region', { name: 'Кошторис' })).toContainText(/7\s?497/);
  const after = await items(page);
  await edit(page, 'Кількість, шт.', '1,5');
  await expect(props.getByRole('alert')).toContainText('ціле');
  expect(await items(page)).toEqual(after);
  await page.getByLabel('Кількість, шт.').press('Escape');
  await page.keyboard.press('Control+z');
  expect(await items(page)).toEqual(updated);
  await page.keyboard.press('Control+z');
  expect(await items(page)).toEqual(original);
});
