import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test('moves the calibrated image bytes into a fresh profile', async ({
  page,
  browser,
  baseURL,
}) => {
  const plan = 'fixtures/plans/synthetic-01.png';
  await page.goto('/');
  await page.getByRole('button', { name: 'Підкладка', exact: true }).click();
  await page.locator('input[accept*="image/png"]').setInputFiles(plan);
  await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Експорт', exact: true }).click();
  const path = await (await download).path();
  const bytes = (await readFile(plan)).toString('base64');
  expect(await readFile(path, 'utf8')).toContain(bytes);
  const other = await browser.newPage({ baseURL });
  try {
    await other.goto('/');
    await other.getByLabel('Файл проєкту').setInputFiles(path);
    await other.getByRole('button', { name: 'Імпортувати' }).click();
    await expect(other.getByRole('tab')).toHaveCount(2);
    await expect(other.getByRole('status')).toHaveText('Збережено');
    await other.reload();
    await expect(other.getByRole('tab')).toHaveCount(2);
    const stored = await other.evaluate(
      () =>
        new Promise<string>((resolve, reject) => {
          const request = indexedDB.open('mebliarnyk');
          request.onsuccess = () => {
            const all = request.result.transaction('blobs').objectStore('blobs').getAll();
            all.onsuccess = () => {
              const [row] = all.result as { blob: Blob }[];
              if (!row) return reject(new Error('Missing image'));
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.readAsDataURL(row.blob);
              request.result.close();
            };
          };
        }),
    );
    expect(stored).toBe('data:image/png;base64,' + bytes);
  } finally {
    await other.close();
  }
});
