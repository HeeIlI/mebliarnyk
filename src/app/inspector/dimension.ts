import { cmToMm, isMm, mmToCm } from '@/domain';
import { commandMessages, type CommandResult } from '@/state';

export function dimension(
  mm: number,
  apply: (value: number) => CommandResult,
  error: (result: CommandResult) => string | undefined = (result) =>
    result.ok ? undefined : commandMessages[result.reason],
) {
  return {
    value: String(mmToCm(mm)).replace('.', ','),
    commit(text: string) {
      // NumberField normalizes expressions to centimetres. Walls may exceed furniture limits.
      const cm = Number(text.replace(',', '.'));
      const value = Number.isFinite(cm) ? cmToMm(cm) : 0;
      if (!isMm(value) || value <= 0 || mmToCm(value) !== cm)
        return 'Введіть додатний розмір із точністю до 1 мм.';
      return error(apply(value));
    },
  };
}
