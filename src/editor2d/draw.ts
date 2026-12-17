import type { Furniture } from '@/domain';
import type { Context } from 'konva/lib/Context';
import { palette as c } from './palette';
import { px, type Viewport, type Size } from './viewport';

export function drawGrid(ctx: Context, v: Viewport, size: Size) {
  for (const step of [100, 1000]) {
    const pitch = px(v, step);
    if (pitch < 6) continue;
    ctx.beginPath();
    for (let x = v.offsetX % pitch; x < size.width; x += pitch) {
      const a = Math.round(x) + 0.5;
      ctx.moveTo(a, 0);
      ctx.lineTo(a, size.height);
    }
    for (let y = v.offsetY % pitch; y < size.height; y += pitch) {
      const a = Math.round(y) + 0.5;
      ctx.moveTo(0, a);
      ctx.lineTo(size.width, a);
    }
    ctx.setAttr('lineWidth', 1);
    ctx.setAttr('strokeStyle', step === 100 ? c.minor : c.major);
    ctx.stroke();
  }
}

// All decoration stays within the footprint so the rotation centre never changes.
export function drawFurniture(
  ctx: Context,
  f: Furniture,
  w: number,
  h: number,
  selected: boolean,
  collision: boolean,
  outside: boolean,
) {
  const g = ctx._context;
  const radius = Math.min(w, h) * 0.08;
  function panel(x: number, y: number, width: number, height: number, fill: string, r = radius) {
    g.beginPath();
    g.roundRect(x * w, y * h, width * w, height * h, r);
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  }
  g.lineWidth = 1;
  g.strokeStyle = c.seam;
  panel(0, 0, 1, 1, c.fabric[f.categoryId] ?? c.fabric.custom);
  if (Math.min(w, h) > 12) {
    if (f.categoryId === 'sofa') {
      panel(0.1, 0.04, 0.8, 0.23, c.shine);
      panel(0.1, 0.27, 0.4, 0.68, c.shine);
      panel(0.5, 0.27, 0.4, 0.68, c.shine);
      panel(0.015, 0.05, 0.085, 0.9, c.shade);
      panel(0.9, 0.05, 0.085, 0.9, c.shade);
    } else if (f.categoryId === 'bed') {
      panel(0.045, 0.045, 0.435, 0.19, c.white);
      panel(0.52, 0.045, 0.435, 0.19, c.white);
      panel(0.025, 0.25, 0.95, 0.72, c.shine);
      panel(0.025, 0.25, 0.95, 0.12, c.shine);
    } else if (f.categoryId === 'chair') {
      panel(0.02, 0.02, 0.96, 0.2, c.shade);
      panel(0.08, 0.22, 0.84, 0.72, c.shine);
    } else if (f.categoryId === 'wardrobe') {
      panel(0.02, 0.04, 0.47, 0.92, c.shine, 1);
      panel(0.51, 0.04, 0.47, 0.92, c.shine, 1);
      panel(0.42, 0.8, 0.16, 0.08, c.shade);
    } else if (f.categoryId === 'table') panel(0.035, 0.055, 0.93, 0.89, c.shine);
  }
  g.strokeStyle = collision ? c.danger : selected ? c.accent : c.secondary;
  g.lineWidth = collision || selected ? 2.5 : 1;
  g.beginPath();
  g.roundRect(0, 0, w, h, radius);
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (w >= 46 && h >= 22) {
    g.font = '600 12px system-ui';
    let name = f.name;
    while (name.length > 2 && g.measureText(name).width > w - 24) name = name.slice(0, -1);
    if (name !== f.name) name += '…';
    const length = Math.min(w - 4, g.measureText(name).width + 12);
    g.beginPath();
    g.roundRect((w - length) / 2, h / 2 - 9, length, 18, 5);
    g.fillStyle = c.label;
    g.fill();
    g.fillStyle = c.text;
    g.fillText(name, w / 2, h / 2, length - 6);
  }
  function badge(x: number, bg: string, fg: string) {
    g.beginPath();
    g.arc(x, 6, 8, 0, 2 * Math.PI);
    g.fillStyle = bg;
    g.fill();
    g.fillStyle = fg;
    g.font = 'bold 12px system-ui';
    g.fillText('!', x, 6);
  }
  if (collision) badge(w - 5, c.danger, c.white);
  if (outside) badge(collision ? Math.min(5, w - 23) : 5, c.warning, c.text);
}
