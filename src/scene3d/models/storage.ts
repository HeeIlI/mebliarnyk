import { repeat, sides, type Generator } from './parts';

export const storage: Generator = (id, p, w, h, d, add) => {
  const edge = Number(p.edge ?? 3);
  const board = Math.min(20, w * 0.06, h * 0.035, d * 0.08);
  const shelf = id === 'shelf',
    open = shelf || id === 'bookcase';
  const island = id === 'kitchen-island';
  const top = island || id === 'kitchen-base' ? Math.min(38, h * 0.08) : 0;
  const depth = island && p.overhang ? d * 0.8 : d;
  const center = (d - depth) / 2;
  const height = h - top;
  const shelves = Number(p.shelves ?? 0);
  if (top) add('worktop', 0, height, 0, w, top, d, 5);
  if (!shelf) {
    for (const side of sides) {
      add('body', (side * (w - board)) / 2, 0, center, board, height, depth, edge);
      add('body', 0, side < 0 ? 0 : height - board, center, w - 2 * board, board, depth, edge);
    }
    if (!open || p.backing)
      add(
        open ? 'back' : 'body',
        0,
        board,
        center - (depth - board) / 2,
        w - 2 * board,
        height - 2 * board,
        board,
      );
  }
  if (shelf && shelves === 1) {
    add('body', 0, 0, 0, w, h, d);
    if (p.brackets) for (const side of sides) add('body', side * w * 0.3, 0, 0, board, h, board);
    return;
  }
  const thick = Math.min(board, (height / (shelves + 2)) * 0.5);
  for (let i = 0; i < shelves; i++) {
    const y = shelf
      ? (i * (height - thick)) / (shelves - 1)
      : ((i + 1) * (height - thick)) / (shelves + 1);
    add('body', 0, y, center, shelf ? w : w - 2 * board, thick, depth - (open ? 0 : 2 * board));
    if (p.brackets && i > 0)
      for (const side of sides)
        add('body', side * w * 0.32, y - thick, -d * 0.25, board, thick, d * 0.45);
  }
  if (open) return;
  const drawers = Number(p.drawers ?? 0);
  const doors = Number(p.doors ?? p.panels ?? (drawers ? 0 : 1));
  const drawerHeight = doors ? height * Math.min(0.46, drawers * 0.13) : height;
  const width = w - 2 * board;
  const pull = Math.min(28, d * 0.09);
  function panel(x: number, y: number, breadth: number, rise: number, mirror = false, offset = 0) {
    const z = d / 2 - pull - offset;
    add(
      mirror ? 'mirror' : 'fronts',
      x,
      y + rise * 0.01,
      z - board / 2,
      breadth * 0.985,
      rise * 0.98,
      board,
      edge,
    );
    add(
      'handles',
      x,
      y + rise * 0.69,
      z + pull / 2,
      breadth * 0.34,
      Math.min(16, rise * 0.12),
      pull,
    );
  }
  repeat(drawers, (_, i) => panel(0, (i * drawerHeight) / drawers, width, drawerHeight / drawers));
  repeat(doors, (f, i) =>
    panel(
      f * width,
      drawerHeight,
      width / doors,
      height - drawerHeight,
      Boolean(p.mirror) && i === 0,
      p.panels ? (i % 2) * board : 0,
    ),
  );
};
