import { it, expect, vi } from 'vitest';
import { createEmptyProject } from '@/domain';
import { importProject, serializeProject, safeName, migrate } from './index';

const doc = createEmptyProject('Дім');
const envelope = {
  document: doc,
  format: 'mebliarnyk',
  schemaVersion: 1,
  exportedAt: doc.updatedAt,
};
const file = (value: unknown) =>
  new File([typeof value === 'string' ? value : JSON.stringify(value)], 'проєкт.json');
it('preserves the original document across an export and import', async () => {
  const { name, text } = serializeProject(doc);
  expect(name).toMatch(/^Дім-\d{4}-\d{2}-\d{2}\.mebliarnyk\.json$/);
  expect(JSON.parse(text)).toMatchObject({ format: 'mebliarnyk', schemaVersion: 1, document: doc });
  expect(await importProject(file(text))).toEqual({ ok: true, value: doc });
  expect(migrate(doc)).toEqual({ ok: true, value: doc });
});
it('normalizes filenames for Windows', () => {
  expect(safeName('  ')).toBe('project');
  expect(safeName('x/\\:*?"<>|')).toBe('x---------');
  expect(safeName('a'.repeat(120))).toHaveLength(80);
});
const invalid: [unknown, RegExp][] = [
  ['', /порожній/],
  ['  ', /порожній/],
  ['{abc', /JSON/],
  [{}, /format/],
  [{ ...envelope, format: 'x' }, /format/],
  [{ ...envelope, schemaVersion: 2 }, /новішою/],
  [{ ...envelope, extra: true }, /зайв/i],
  [{ ...envelope, document: { ...doc, schemaVersion: 2 } }, /новішою/],
  [{ ...envelope, document: { ...doc, unit: 'cm' } }, /document.unit/],
  [
    {
      ...envelope,
      document: {
        ...doc,
        nodes: { n: { id: 'n', levelId: Object.keys(doc.levels)[0], position: { x: 2.5, y: 0 } } },
      },
    },
    /document.nodes.n.position.x: має бути цілим числом/,
  ],
  [
    {
      ...envelope,
      document: {
        ...doc,
        furniture: Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [i, {}])),
      },
    },
    /document.furniture/,
  ],
];
it.each(invalid)('rejects invalid envelope #%#', async (input, pattern) => {
  const result = await importProject(file(input));
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toMatch(pattern);
});
it('checks file size before reading', async () => {
  const large = new File([new Uint8Array(11 * 1024 * 1024)], 'big.json');
  const read = vi.spyOn(large, 'text');
  const result = await importProject(large);
  expect(read).not.toHaveBeenCalled();
  if (!result.ok) expect(result.error).toContain('10 МБ');
  expect(result.ok).toBe(false);
});
it('reports file system read failures', async () => {
  const data = file(envelope);
  vi.spyOn(data, 'text').mockRejectedValue(new Error());
  expect((await importProject(data)).ok).toBe(false);
});
