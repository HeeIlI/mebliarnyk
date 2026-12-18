import {
  useId,
  type ComponentProps,
  type ReactNode,
  type KeyboardEvent,
} from 'react';
import { Button } from './Kit';
type Choice = {
  label: string;
  options: readonly string[];
  value: number;
  onChange: (index: number) => void;
};

function navigate(e: KeyboardEvent, current: number, count: number) {
  const index: Record<string, number> = {
    Home: 0,
    End: count - 1,
    ArrowRight: current + 1,
    ArrowDown: current + 1,
    ArrowLeft: current - 1,
    ArrowUp: current - 1,
  };
  const next = index[e.key];
  if (typeof next !== 'number') return;
  e.preventDefault();
  return (next + count) % count;
}
export function Segmented({
  label,
  options,
  value,
  onChange,
  panels,
}: Choice & { panels?: ReactNode[] }) {
  const id = useId();
  return (
    <>
      <div
        role={panels ? 'tablist' : 'group'}
        className={panels ? 'tabs' : 'segment'}
        aria-label={label}
      >
        {options.map((name, i) => (
          <Button
            key={i}
            id={id + i}
            aria-label={name}
            role={panels ? 'tab' : undefined}
            aria-selected={panels ? i === value : undefined}
            aria-pressed={panels ? undefined : i === value}
            aria-controls={panels ? id + 'panel' + i : undefined}
            tabIndex={i === value ? 0 : -1}
            onClick={() => onChange(i)}
            onKeyDown={(e) => {
              const next = navigate(e, i, options.length);
              if (next !== undefined) {
                document.getElementById(id + next)?.focus();
                onChange(next);
              }
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      {panels?.map((panel, i) => (
        <div
          role="tabpanel"
          key={i}
          id={id + 'panel' + i}
          hidden={i !== value}
          aria-labelledby={id + i}
          tabIndex={0}
        >
          {i === value && panel}
        </div>
      ))}
    </>
  );
}
export function Tabs(props: Choice & { panels: ReactNode[] }) {
  return <Segmented {...props} />;
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="panel">
      <summary>{title}</summary>
      {children}
    </details>
  );
}
export function Select({ label, ...props }: ComponentProps<'select'> & { label: string }) {
  return <select aria-label={label} {...props} />;
}
export function Slider({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return <input {...props} aria-label={label} type="range" />;
}
export function Swatch({
  label,
  color,
  ...props
}: ComponentProps<'button'> & { label: string; color: string }) {
  return (
    <Button
      aria-label={label}
      title={label}
      {...props}
      className="swatch"
      style={{ backgroundColor: color }}
    />
  );
}
