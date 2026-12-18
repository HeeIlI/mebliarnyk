import { cmToMm, mmToCm, MAX_FURNITURE_SIZE_MM, type Furniture } from '@/domain';
function decimal(s: string) {
  const raw = s.trim().replace(',', '.');
  if (!/^[+-]?\d+(\.\d+)?$/.test(raw)) return;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}
export function parseCm(text: string, precision: 'cm' | 'mm' = 'cm') {
  const n = decimal(text);
  if (n === undefined || n < 1 || (precision === 'cm' && !Number.isInteger(n))) return;
  const mm = cmToMm(n);
  return mmToCm(mm) === n && mm <= MAX_FURNITURE_SIZE_MM ? mm : undefined;
}
export const parseAngle = decimal;
function preset(
  categoryId: Furniture['categoryId'],
  name: string,
  widthMm: number,
  depthMm: number,
  heightMm: number,
) {
  return { categoryId, name, widthMm, depthMm, heightMm };
}
export const presets = [
  preset('bed', 'Ліжко', 1600, 2000, 450),
  preset('sofa', 'Диван', 2200, 950, 850),
  preset('table', 'Стіл', 1400, 800, 750),
  preset('wardrobe', 'Шафа', 1800, 600, 2200),
  preset('chair', 'Стілець', 450, 500, 900),
];
