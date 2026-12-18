const scale = { мм: 1, см: 10, м: 1000, '°': 1 };
export type Unit = keyof typeof scale;

// A sum of signed products. Only a number may carry a unit, never executable input.
export function measure(text: string, unit: Unit) {
  let rest = text.trim().replaceAll(',', '.');
  let total = 0,
    term = 0,
    op = '+';
  while (true) {
    const part = /^([+-]?\d+(?:\.\d+)?)\s*(мм|см|м|°)?\s*/u.exec(rest);
    if (!part) return;
    const suffix = (part[2] ?? unit) as Unit;
    if ((unit === '°') !== (suffix === '°')) return;
    const n = (Number(part[1]) * scale[suffix]) / scale[unit];
    if (op === '*') term *= n;
    else if (op === '/') term /= n;
    else {
      total += term;
      term = op === '-' ? -n : n;
    }
    rest = rest.slice(part[0].length);
    if (!rest) break;
    op = rest.charAt(0);
    if (!'+-*/'.includes(op)) return;
    rest = rest.slice(1).trimStart();
  }
  const result = total + term;
  return Number.isFinite(result) ? Number(result.toFixed(8)) : undefined;
}
export const step = (e: { shiftKey: boolean; altKey: boolean }) =>
  e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
export const display = (n: number) => String(Number(n.toFixed(8))).replace('.', ',');
