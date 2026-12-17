import { expect, it } from 'vitest';
import apartment from '../../fixtures/v1/apartment-2-levels.json';
import recognized from '../../fixtures/v1/recognized-plan.json';
import { parseProjectDocument, ProjectDocument, type Opening } from './schema';

const fixtures = import.meta.glob('../../fixtures/v1/*.json', { eager: true, import: 'default' });

it.each(Object.entries(fixtures))('parses v1 fixture %s', (_path, raw) => {
  expect(parseProjectDocument(raw)).toEqual({ ok: true, value: raw });
});

const level = 'apartment:L1';
const upper = 'apartment:L2';
const n = (i: number) => level + '-n' + i;
const w = level + '-w0';
const r = level + '-room';
const door = 'door-1';

const cases: [string, (doc: ProjectDocument) => void][] = [
  [
    'levels',
    (d) => {
      d.levels = {};
    },
  ],
  [
    'levels.' + upper + '.order',
    (d) => {
      const l = d.levels[upper];
      if (l) l.order = 0;
    },
  ],
  [
    'nodes.' + n(0) + '.id',
    (d) => {
      const node = d.nodes[n(0)];
      if (node) node.id = 'mismatch';
    },
  ],
  [
    'furniture.' + n(0) + '.id',
    (d) => {
      const item = d.furniture['item-1'];
      if (item) d.furniture[n(0)] = { ...item, id: n(0) };
    },
  ],
  [
    'nodes.' + n(0) + '.levelId',
    (d) => {
      const node = d.nodes[n(0)];
      if (node) node.levelId = 'missing';
    },
  ],
  [
    'furniture.item-1.levelId',
    (d) => {
      const item = d.furniture['item-1'];
      if (item) item.levelId = 'missing';
    },
  ],
  [
    'walls.' + w + '.startNodeId',
    (d) => {
      const wall = d.walls[w];
      if (wall) wall.startNodeId = upper + '-n0';
    },
  ],
  [
    'walls.' + w + '.endNodeId',
    (d) => {
      const wall = d.walls[w];
      if (wall) wall.endNodeId = n(0);
    },
  ],
  [
    'walls.' + w + '.endNodeId',
    (d) => {
      const node = d.nodes[n(1)];
      const first = d.nodes[n(0)];
      if (node && first) node.position = first.position;
    },
  ],
  [
    'walls.duplicate.endNodeId',
    (d) => {
      const wall = d.walls[w];
      if (wall)
        d.walls.duplicate = {
          ...wall,
          id: 'duplicate',
          startNodeId: wall.endNodeId,
          endNodeId: wall.startNodeId,
        };
    },
  ],
  [
    'rooms.' + r + '.nodeIds.0',
    (d) => {
      delete d.walls[w];
    },
  ],
  [
    'rooms.' + r + '.nodeIds.0',
    (d) => {
      const room = d.rooms[r];
      if (room) room.nodeIds[0] = upper + '-n0';
    },
  ],
  [
    'rooms.' + r + '.nodeIds',
    (d) => {
      const room = d.rooms[r];
      if (room) room.nodeIds = [...room.nodeIds, ...room.nodeIds];
    },
  ],
  [
    'openings.' + door + '.wallId',
    (d) => {
      const opening = d.openings[door];
      if (opening) opening.wallId = 'partition';
    },
  ],
  [
    'openings.' + door + '.door',
    (d) => {
      const opening = d.openings[door];
      if (opening) delete opening.door;
    },
  ],
  [
    'openings.' + door + '.window',
    (d) => {
      const opening = d.openings[door];
      if (opening) opening.window = { type: 'fixed', sections: 1 };
    },
  ],
  [
    'openings.' + door + '.sillMm',
    (d) => {
      const opening = d.openings[door];
      if (opening) opening.sillMm = 1;
    },
  ],
  [
    'openings.' + door + '.widthMm',
    (d) => {
      const opening = d.openings[door];
      if (opening) opening.widthMm = 7000;
    },
  ],
  [
    'openings.' + door + '.heightMm',
    (d) => {
      const opening = d.openings[door];
      if (opening) opening.heightMm = 2701;
    },
  ],
  [
    'openings.other.offsetMm',
    (d) => {
      const opening = d.openings[door];
      if (opening) d.openings.other = { ...opening, id: 'other', offsetMm: opening.offsetMm + 1 };
    },
  ],
  [
    'ceilingZones.zone.roomId',
    (d) => {
      const zone = d.ceilingZones.zone;
      if (zone) zone.roomId = 'missing';
    },
  ],
  [
    'ceilingZones.zone.points',
    (d) => {
      const zone = d.ceilingZones.zone;
      if (zone)
        zone.points = [
          { x: 0, y: 0 },
          { x: 50, y: 50 },
          { x: 0, y: 50 },
          { x: 50, y: 0 },
        ];
    },
  ],
];

it.each(cases)('rejects broken integrity at %s', (path, modify) => {
  const doc = ProjectDocument.parse(apartment);
  modify(doc);
  const result = parseProjectDocument(doc);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.issues.map((issue) => issue.path.join('.'))).toContain(path);
});

it('allows touching openings and leaves room containment to geometry', () => {
  const doc = ProjectDocument.parse(apartment);
  const opening = doc.openings[door];
  if (!opening) throw new Error('fixture missing door');
  const passage: Opening = {
    id: 'passage',
    wallId: opening.wallId,
    kind: 'passage',
    offsetMm: opening.offsetMm + opening.widthMm,
    widthMm: 300,
    heightMm: 2000,
    sillMm: 0,
  };
  doc.openings.passage = passage;
  const zone = doc.ceilingZones.zone;
  if (zone) zone.points = zone.points.map(({ x, y }) => ({ x: x - 10000, y }));
  expect(parseProjectDocument(doc).ok).toBe(true);
});

it('rejects invalid blob IDs without checking whether a blob exists', () => {
  const doc = { ...recognized, underlays: { plan: { ...recognized.underlays.plan, blobId: '' } } };
  const result = parseProjectDocument(doc);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.issues[0]?.path).toEqual(['underlays', 'plan', 'blobId']);
});
