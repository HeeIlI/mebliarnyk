import { Select } from '@/ui';

export function FinishField({
  title,
  label,
  value,
  options,
  change,
}: {
  title: string;
  label: string;
  value?: string;
  options: readonly (readonly [string, string])[];
  change: (value?: string) => void;
}) {
  return (
    <label className="pair">
      {title}
      <Select
        label={label}
        value={value ?? ''}
        onChange={(e) => change(e.currentTarget.value || undefined)}
      >
        <option value="">Автоматично</option>
        {value && !options.some(([key]) => key === value) && <option value={value}>{value}</option>}
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </Select>
    </label>
  );
}
