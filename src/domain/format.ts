import { mm2ToM2, mmToMeters, minorToMajor } from './units';
const length = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 3 });
const area = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });

export const formatLengthM = (mm: number) => length.format(mmToMeters(mm)) + ' м';
export const formatAreaM2 = (mm2: number) => area.format(mm2ToM2(mm2)) + ' м²';
export function formatMoney(minor: number, currency: string) {
  return new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(minorToMajor(minor));
}
