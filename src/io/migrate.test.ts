import { expect, it } from 'vitest';
import { parseProjectDocument } from '@/domain';
import { importProject, migrate } from './index';

const v1Fixtures = import.meta.glob('../../fixtures/v1/*.json', { eager: true, import: 'default' });
const fixtures = import.meta.glob('../../fixtures/v0/*.json', { eager: true, import: 'default' });

it.each(Object.entries(fixtures))(
  'migrates %s deterministically to a valid v1 document',
  async (path, raw) => {
    const original = structuredClone(raw);
    const result = migrate(raw);
    expect(raw).toEqual(original);
    expect(result).toMatchObject({ ok: true, value: { schemaVersion: 1 } });
    if (!result.ok) return;
    const golden = v1Fixtures[path.replace('/v0/', '/v1/')];
    expect(result.value).toEqual(golden);
    expect(migrate(result.value)).toEqual(result);
    expect(migrate(raw)).toEqual(result);
    expect(parseProjectDocument(result.value)).toEqual(result);
    const level = result.value.levels[result.value.id + ':L1'];
    expect(level).toMatchObject({ order: 0, name: 'Поверх 1', slabMm: 200 });
    expect(level?.heightMm).toBe(
      Object.keys(result.value.walls).length
        ? Math.max(...Object.values(result.value.walls).map((w) => w.heightMm ?? 0))
        : 2700,
    );
    expect(result.value.familyId).toBe(result.value.id);
    expect(result.value.ceilingZones).toEqual({});
    expect(result.value.underlays).toEqual({});
    const envelope = {
      format: 'mebliarnyk',
      document: raw,
      exportedAt: result.value.updatedAt,
      schemaVersion: 0,
    };
    expect(await importProject(new File([JSON.stringify(envelope)], path))).toEqual(result);
  },
);

it.each([-1, 2, '0', 0.5, undefined])('rejects unsupported version %s', (schemaVersion) => {
  expect(migrate({ schemaVersion }).ok).toBe(false);
});

it('rejects malformed or mixed-version legacy records without throwing', () => {
  expect(migrate({ schemaVersion: 0, nodes: [] }).ok).toBe(false);
  expect(migrate({ schemaVersion: 0, nodes: { n: null } }).ok).toBe(false);
  expect(migrate({ schemaVersion: 0, furniture: { x: { kind: 'desk' } } }).ok).toBe(false);
});

it('assigns default door and window metadata to legacy openings', () => {
  const raw = fixtures['../../fixtures/v0/demo-room.json'];
  if (!raw || typeof raw !== 'object') throw new Error('Missing fixture');
  const base = { wallId: 'w0', offsetMm: 0, widthMm: 800, heightMm: 2100, sillMm: 0 };
  const migrated = migrate({
    ...raw,
    openings: {
      entry: { ...base, id: 'entry', kind: 'door' },
      glass: { ...base, id: 'glass', kind: 'window', offsetMm: 900, heightMm: 1400, sillMm: 850 },
    },
  });
  expect(migrated).toMatchObject({
    ok: true,
    value: {
      openings: {
        entry: { door: { leaf: 'single', hinge: 'start', opensTo: 'pos' } },
        glass: { window: { type: 'casement', sections: 1 } },
      },
    },
  });
});
