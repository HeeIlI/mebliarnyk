/// <reference lib="dom" />
import { expect, test } from '@playwright/test';

test('offers a desktop update, defers it, and retries after an error', async ({ page }) => {
  await page.addInitScript(() => {
    const bridge = new EventTarget();
    Object.assign(bridge, {
      postMessage(message: unknown) {
        document.dispatchEvent(new CustomEvent('desktop-request', { detail: message }));
      },
    });
    const windowWithBridge = window as Window & { chrome?: object };
    Object.defineProperty((windowWithBridge.chrome ??= {}), 'webview', { value: bridge });
    document.addEventListener('release-fixture', (event) => {
      bridge.dispatchEvent(
        new MessageEvent('message', { data: (event as CustomEvent<unknown>).detail }),
      );
    });
  });
  await page.goto('/');
  await expect(page.getByTestId('editor2d')).toBeVisible();
  const deliver = (data: object) =>
    page.evaluate(
      (detail) => document.dispatchEvent(new CustomEvent('release-fixture', { detail })),
      data,
    );
  const announce = (version: string) =>
    deliver({
      type: 'update-available',
      version,
      notes: 'Покращено графіку.',
    });
  const update = page.getByRole('button', { name: 'Оновити зараз' });
  await announce('0.3.0');
  await expect(page.getByText('Доступне оновлення 0.3.0')).toBeVisible();
  await expect(page.getByText('Покращено графіку.')).toBeVisible();
  await page.getByRole('button', { name: 'Пізніше' }).click();
  await announce('0.3.0');
  await expect(page.getByText('Доступне оновлення 0.3.0')).toBeHidden();

  await announce('0.4.0');
  await expect(page.getByText('Доступне оновлення 0.4.0')).toBeVisible();
  await page.evaluate(() => {
    document.addEventListener('desktop-request', (event) => {
      const request = (event as CustomEvent<{ type: string; version: string }>).detail;
      if (request.type === 'install-update') document.body.dataset.installVersion = request.version;
    });
  });
  await update.click();
  await expect(page.locator('body')).toHaveAttribute('data-install-version', '0.4.0');
  await expect(update).toBeDisabled();
  await deliver({
    type: 'update-error',
    reason: 'Не вдалося зберегти проєкт. Оновлення відкладено.',
  });
  await expect(page.getByText('Не вдалося зберегти проєкт. Оновлення відкладено.')).toBeVisible();
  await expect(update).toBeEnabled();
});
