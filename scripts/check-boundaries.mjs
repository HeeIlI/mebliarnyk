import assert from 'node:assert/strict';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const fixtures = [
  ['recognition', "import '@/state';", false],
  ['recognition', "import '@/geometry';", true],
  ['state/commands/structure', "import '@/ui';", false],
  ['state/commands/structure', "import '../../../ui';", false],
  ['catalog', "import '@/ui';", false],
  ['io', "import '@/geometry';", true],
  ['scene3d', "import { loadCatalog } from '@/catalog';", false],
  ['scene3d', "import * as catalog from '@/catalog';", false],
  ['scene3d', "import { type CatalogProduct, resolveModel } from '@/catalog';", true],
  ['scene3d', "import { loadMaterials, resolveModel } from '@/catalog';", true],
  ['scene3d', "import type { CatalogProduct } from '@/catalog';", true],
];

for (const [module, source, allowed] of fixtures) {
  const filePath = `src/${module}/index.ts`;
  const [result] = await eslint.lintText(source, { filePath });
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
  const rejected = result.messages.some((m) => m.ruleId === 'no-restricted-imports');
  assert.equal(rejected, !allowed, `${filePath}: ${source}`);
}
