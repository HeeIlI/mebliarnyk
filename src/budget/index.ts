import type { ProjectDocument } from '@/domain';

type BudgetLine = {
  id: string;
  name: string;
  quantity: number;
  currency: string;
  unitPriceMinor: number;
  totalMinor: number;
};

export function computeBudget({ furniture }: Pick<ProjectDocument, 'furniture'>) {
  const lines: BudgetLine[] = [];
  const totalsByCurrency: Record<string, number> = {};
  const unknownPriceIds: string[] = [];
  for (const { id, name, product } of Object.values(furniture)) {
    if (product?.unitPriceMinor === undefined || !product.currency) {
      unknownPriceIds.push(id);
      continue;
    }
    const { quantity, currency, unitPriceMinor } = product;
    const totalMinor = quantity * unitPriceMinor;
    lines.push({ id, name, quantity, currency, unitPriceMinor, totalMinor });
    totalsByCurrency[currency] = (totalsByCurrency[currency] ?? 0) + totalMinor;
  }
  return { lines, totalsByCurrency, unknownPriceIds };
}
