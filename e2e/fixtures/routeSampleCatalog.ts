import type { Page } from '@playwright/test';
import sample from './sampleCatalog.json' with { type: 'json' };

export function routeSampleCatalog(page: Page) {
  return page.route('**/catalog/catalog.json', (route) => route.fulfill({ json: sample }));
}
