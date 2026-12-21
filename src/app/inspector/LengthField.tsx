import type { ComponentProps } from 'react';
import { usePreferences } from '@/state';
import { NumberField } from '@/ui';

const units = { mm: 'мм', cm: 'см', m: 'м' } as const;

// Inspector commands receive centimetres even when the field displays another unit.
export function LengthField(props: ComponentProps<typeof NumberField>) {
  const unit = usePreferences((prefs) => units[prefs.units]);
  if (unit === 'см' || props.unit === '°' || !props.label.endsWith(', см')) {
    return <NumberField {...props} />;
  }
  const factor = unit === 'мм' ? 10 : 0.01;
  const convert = (text: string, multiplier: number) =>
    String(Number((Number(text.replace(',', '.')) * multiplier).toFixed(8))).replace('.', ',');
  return (
    <NumberField
      {...props}
      key={unit}
      label={props.label.slice(0, -2) + unit}
      unit={unit}
      value={convert(props.value, factor)}
      commit={(text, key) => props.commit(convert(text, 1 / factor), key)}
    />
  );
}
