import { describe, expect, it } from 'vitest';
import demo from '../../fixtures/v1/demo-room.json';
import empty from '../../fixtures/v1/empty.json';
import {
  cmToMm,
  createEmptyProject,
  formatAreaM2,
  formatLengthM,
  formatMoney,
  mmToCm,
  newId,
  parseProjectDocument,
  ProductSnapshot,
  Room,
} from './index';

describe('v1 contract', () => {
  it.each([demo, empty])('accepts immutable fixture $id', (doc) => {
    expect(parseProjectDocument(doc)).toEqual({ ok: true, value: doc });
  });
  it('creates distinct valid ids', () => {
    expect(newId()).not.toBe(newId());
    expect(parseProjectDocument(createEmptyProject('Квартира')).ok).toBe(true);
    expect(() => createEmptyProject(' ')).toThrow();
  });
  const sofa = demo.furniture.sofa;
  const wall = demo.walls.w0;
  const chair = (patch: object) => ({ furniture: { sofa: { ...sofa, ...patch } } });
  const w = (patch: object) => ({ walls: { ...demo.walls, w0: { ...wall, ...patch } } });
  const room = (nodeIds: string[]) => ({ rooms: { living: { ...demo.rooms.living, nodeIds } } });
  const product = (patch: object) => chair({ product: { ...sofa.product, ...patch } });
  const opening = {
    id: 'door',
    wallId: 'none',
    kind: 'door',
    door: { leaf: 'single', hinge: 'start', opensTo: 'pos' },
    offsetMm: 0,
    sillMm: 0,
    heightMm: 2000,
    widthMm: 800,
  };
  const cases: [string, object][] = [
    ['id', { id: '' }],
    ['schemaVersion', { schemaVersion: 0 }],
    ['name', { name: ' ' }],
    ['name', { name: 'x'.repeat(81) }],
    ['unit', { unit: 'm' }],
    ['updatedAt', { updatedAt: 'now' }],
    ['', { extra: 1 }],
    ['furniture.sofa.id', chair({ id: 'other' })],
    ['furniture.sofa.name', chair({ name: '' })],
    ['furniture.sofa.categoryId', chair({ categoryId: 'Bad category' })],
    ['furniture.sofa.widthMm', chair({ widthMm: 1.2 })],
    ['furniture.sofa.depthMm', chair({ depthMm: 0 })],
    ['furniture.sofa.heightMm', chair({ heightMm: -1 })],
    ['furniture.sofa.widthMm', chair({ widthMm: 20001 })],
    ...[NaN, Infinity, -1, 360].map((rotationDeg): [string, object] => [
      'furniture.sofa.rotationDeg',
      chair({ rotationDeg }),
    ]),
    ['furniture.sofa.position.x', chair({ position: { x: -1000001, y: 0 } })],
    ['furniture.sofa.position.y', chair({ position: { x: 0, y: 2.1 } })],
    ['furniture.sofa.product.quantity', product({ quantity: 0 })],
    ['furniture.sofa.product.unitPriceMinor', product({ unitPriceMinor: -1, currency: 'UAH' })],
    ['furniture.sofa.product.currency', product({ currency: 'uah' })],
    ['furniture.sofa.product.currency', product({ unitPriceMinor: 0 })],
    ['furniture.sofa.product.sourceUrl', product({ sourceUrl: 'javascript:evil' })],
    ['walls.w0.thicknessMm', w({ thicknessMm: -1 })],
    ['walls.w0.role', w({ role: 'unknown-role' })],
    ['walls.w0.startNodeId', w({ startNodeId: 'missing' })],
    ['walls.w0.endNodeId', w({ endNodeId: 'constructor' })],
    ['rooms.living.nodeIds', room(['n0', 'n1'])],
    ['rooms.living.nodeIds.1', room(['n0', 'unknown', 'n2', 'n3'])],
    ['openings.door.wallId', { openings: { door: opening } }],
    ['openings.door.offsetMm', { openings: { door: { ...opening, offsetMm: -1 } } }],
    [
      'furniture',
      {
        furniture: Object.fromEntries(
          Array.from({ length: 2001 }, (_, i) => [i, { ...sofa, id: String(i) }]),
        ),
      },
    ],
    [
      'rooms',
      {
        rooms: Object.fromEntries(
          Array.from({ length: 501 }, (_, i) => [i, { ...demo.rooms.living, id: String(i) }]),
        ),
      },
    ],
  ];
  it.each(cases)('rejects at %s', (path, patch) => {
    const result = parseProjectDocument({ ...demo, ...patch });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.path.join('.'))).toContain(path);
  });
  it('never throws on untrusted input', () => {
    for (const input of [
      null,
      undefined,
      false,
      [],
      Symbol(),
      {
        get id() {
          throw new Error();
        },
      },
    ])
      expect(parseProjectDocument(input).ok).toBe(false);
    expect(
      parseProjectDocument({ ...demo, nodes: JSON.parse('{"__proto__":{}}') as unknown }).ok,
    ).toBe(false);
  });
  it('allows zero price, https links and three node room records', () => {
    expect(
      ProductSnapshot.safeParse({
        name: 'A',
        quantity: 1,
        unitPriceMinor: 0,
        currency: 'UAH',
        sourceUrl: 'https://example.org',
      }).success,
    ).toBe(true);
    expect(
      Room.safeParse({ id: 'x', levelId: 'l', name: 'x', nodeIds: ['1', '2', '3'] }).success,
    ).toBe(true);
  });
  it('formats only at UI boundaries', () => {
    expect(cmToMm(12.5)).toBe(125);
    expect(mmToCm(125)).toBe(12.5);
    expect(formatLengthM(2200)).toBe('2,2 м');
    expect(formatAreaM2(7_040_000)).toBe('7,04 м²');
    expect(formatMoney(1234500, 'UAH').replace(/\s/g, ' ')).toMatch(/12 345.*(?:грн|₴)/);
  });
});
