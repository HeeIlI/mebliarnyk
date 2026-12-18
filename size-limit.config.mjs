import { globSync } from 'node:fs';
import budgets from './.size-limit.json' with { type: 'json' };

// Enforce new budgets as soon as the corresponding Build 2 outputs exist.
// Unlike --ignore-missing, this keeps all existing bundles mandatory.
const upcoming = new Set([
  'dist/assets/catalog-*.js',
  'dist/assets/recognition-*.js',
  'dist/catalog/index.json',
]);
export default budgets.filter(({ path }) => !upcoming.has(path) || globSync(path).length > 0);
