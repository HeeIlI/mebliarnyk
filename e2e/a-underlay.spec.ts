import { test, expect } from '@playwright/test';
import type { ProjectDocument, Point } from '../src/domain';
type Hook = { getDocument: () => ProjectDocument; worldToScreen: (p: Point) => Point };
test('calibrates a synthetic image and retains its scale after reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Підкладка', exact: true }).click();
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error();
    ctx.lineWidth = 4;
    ctx.strokeRect(25, 25, 300, 200);
    return canvas.toDataURL().split(',')[1] ?? '';
  });
  await page.locator('input[accept*="image/png"]').setInputFiles({
    name: 'synthetic-01.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  });
  await expect(page.getByText('Вкажіть початок відрізка')).toBeVisible();
  const click = async (x: number, y: number) => {
    const pt = await page.evaluate(
      (p) => (window.__mebliarnyk as unknown as Hook).worldToScreen(p),
      { x, y },
    );
    await page.mouse.click(pt.x, pt.y);
  };
  await click(250, 250);
  await click(3250, 250);
  await page.getByLabel('Реальна довжина, см').fill('300');
  await page.getByRole('button', { name: 'Застосувати', exact: true }).click();
  await page.keyboard.press('KeyW');
  await click(250, 250);
  await click(3250, 250);
  await click(3250, 2250);
  await page.keyboard.press('Enter');
  const read = () => page.evaluate(() => (window.__mebliarnyk as unknown as Hook).getDocument());
  await expect.poll(async () => Object.keys((await read()).walls).length).toBe(2);
  const doc = await read();
  const lengths = Object.values(doc.walls)
    .map((w) => {
      const a = doc.nodes[w.startNodeId]?.position,
        b = doc.nodes[w.endNodeId]?.position;
      if (!a || !b) throw Error();
      return Math.hypot(a.x - b.x, a.y - b.y);
    })
    .sort((a, b) => a - b);
  expect(Math.abs((lengths[0] ?? 0) - 2000)).toBeLessThanOrEqual(20);
  expect(Math.abs((lengths[1] ?? 0) - 3000)).toBeLessThanOrEqual(30);
  await expect(page.getByText('Збережено', { exact: true }).first()).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => '__mebliarnyk' in window);
  expect((await read()).underlays).toEqual(doc.underlays);
});
