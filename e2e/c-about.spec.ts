import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('About shows the Windows version, build, offline credits and returns focus', async ({
  page,
}) => {
  const project = readFileSync('desktop/Mebliarnyk.csproj', 'utf8');
  const version = project.match(/<Version>([^<]+)<\/Version>/)?.[1];
  if (!version) throw new Error('No Windows version');
  const build = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  const about = page.getByRole('button', { name: 'Про програму' });
  await expect(about).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Експорт', exact: true })).toBeInViewport({
    ratio: 1,
  });
  await expect(page.getByRole('contentinfo')).toContainText(version);
  await about.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Про програму' });
  await expect(dialog).toContainText('Меблярник ' + version);
  await expect(dialog).toContainText('Збірка ' + build);
  const latest = dialog.getByRole('link', { name: 'Останній випуск на GitHub' });
  await expect(latest).toHaveAttribute(
    'href',
    'https://github.com/HeeIlI/mebliarnyk/releases/latest',
  );
  await expect(latest).toHaveAttribute('target', '_blank');
  await expect(latest).toHaveAttribute('rel', 'noopener noreferrer');
  await dialog.getByText('Автори моделей і текстур').click();
  await expect(dialog.getByText(/rockingchair-01.*Jorge Camacho/)).toBeVisible();
  await expect(dialog.getByText(/wool-boucle.*Rico Cilliers/)).toBeVisible();
  await dialog.getByText('Ліцензія шрифту Inter').click();
  await expect(dialog.getByText(/PERMISSION AND CONDITIONS/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(about).toBeFocused();
});
