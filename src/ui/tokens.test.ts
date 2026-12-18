/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
const css = readFileSync('src/ui/tokens.css', 'utf8');
function luminance(color: string) {
  const channels = [1, 3, 5].map((i) => {
    const n = parseInt(color.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}
it.each(['light', 'dark'])('meets AA in %s mode', (mode) => {
  const values = new Map(
    Array.from(css.matchAll(/--([\w-]+):\s*light-dark\(\s*(#\w+),\s*(#\w+)\s*\)/g), (m) => [
      m[1],
      mode === 'light' ? m[2] : m[3],
    ]),
  );
  function check(a: string, b: string, min = 4.5) {
    expect(values.has(a), a).toBe(true);
    expect(values.has(b), b).toBe(true);
    const x = luminance(values.get(a)!);
    const y = luminance(values.get(b)!);
    expect(
      (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05),
      a + ' on ' + b,
    ).toBeGreaterThanOrEqual(min);
  }
  for (const bg of ['paper', 'surface', 'soft']) {
    for (const fg of ['ink', 'muted', 'accent', 'danger', 'warn', 'ok', 'deep']) check(fg, bg);
    check('focus', bg, 3);
  }
  check('warn', 'sand');
  check('edge', 'surface', 3);
  check('edge', 'paper', 3);
  for (const fg of ['wall', 'selection', 'guide']) check(fg, 'canvas', 3);
});
it('supplies a local variable font and the vector sprite', () => {
  expect(readFileSync('public/fonts/InterVariable.woff2').toString('ascii', 0, 4)).toBe('wOF2');
  const icons = readFileSync('public/icons.svg', 'utf8');
  const ids = Array.from(icons.matchAll(/<symbol id="([^"]+)"/g), (m) => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of [
    'build',
    'furnish',
    'ceiling',
    'wall',
    'window',
    'door',
    'opening',
    'ruler',
    'underlay',
    'zone',
    'light',
    'catalog',
    'bed',
    'sofa',
    'table',
    'wardrobe',
    'chair',
    'custom',
  ])
    expect(ids).toContain(id);
});
