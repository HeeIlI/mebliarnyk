import {
  cloneElement,
  type ReactElement,
  useId,
  useLayoutEffect,
  useState,
  useRef,
  type ComponentProps,
  type ReactNode,
  type KeyboardEvent,
} from 'react';
import { Button } from './Kit';
type Content = { label: string; children: ReactElement<{ 'aria-describedby'?: string }> };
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
export function Tooltip({ label, shortcut, children }: Content & { shortcut?: string }) {
  const id = useId();
  const [visible, show] = useState(false);
  return (
    <span
      className="tooltip"
      onMouseEnter={() => show(true)}
      onMouseLeave={() => show(false)}
      onFocus={() => show(true)}
      onBlur={() => show(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          show(false);
        }
      }}
    >
      {cloneElement(children, {
        'aria-describedby': visible ? id : children.props['aria-describedby'],
      })}
      {visible && (
        <span role="tooltip" id={id}>
          {label} {shortcut && <kbd>{shortcut}</kbd>}
        </span>
      )}
    </span>
  );
}
type Actions = { label: string; items: readonly { label: string; run: () => void }[] };
type Point = { x: number; y: number };
export function Popover({
  label,
  children,
  items,
  context,
}: {
  label: string;
  children?: ReactNode;
  items?: Actions['items'];
  context?: boolean;
}) {
  const [point, set] = useState<Point>();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();
  function close() {
    set(undefined);
    trigger.current?.focus();
  }
  function open() {
    const r = trigger.current?.getBoundingClientRect();
    if (r) set({ x: r.left, y: r.bottom + 4 });
  }
  useLayoutEffect(() => {
    const box = popup.current;
    if (!box || !point) return;
    if (typeof box.showPopover === 'function' && !box.matches(':popover-open')) box.showPopover();
    box.style.left = Math.max(4, Math.min(point.x, innerWidth - box.offsetWidth - 4)) + 'px';
    box.style.top = Math.max(4, Math.min(point.y, innerHeight - box.offsetHeight - 4)) + 'px';
    (box.querySelector<HTMLElement>('button,input,select,a[href]') ?? box).focus();
  }, [point]);
  return (
    <>
      <Button
        ref={trigger}
        aria-label={label}
        aria-haspopup={items ? 'menu' : 'dialog'}
        aria-expanded={!!point}
        aria-controls={point ? id : undefined}
        onClick={() => (point ? close() : open())}
        onKeyDown={(e) => {
          if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu' || e.key === 'ArrowDown') {
            e.preventDefault();
            open();
          }
        }}
        onContextMenu={
          context
            ? (e) => {
                e.preventDefault();
                set({ x: e.clientX, y: e.clientY });
              }
            : undefined
        }
      >
        {context ? children : label}
      </Button>
      {point && (
        <div
          ref={popup}
          role={items ? 'menu' : 'dialog'}
          className="flyout"
          id={id}
          popover={typeof HTMLElement.prototype.showPopover === 'function' ? 'auto' : undefined}
          tabIndex={-1}
          aria-label={label}
          onBlur={(e) => {
            if (
              e.relatedTarget instanceof Node &&
              !e.currentTarget.contains(e.relatedTarget) &&
              e.relatedTarget !== trigger.current
            )
              set(undefined);
          }}
          onToggle={(e) => {
            if (e.newState === 'closed') set(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
              return;
            }
            if (!items) return;
            const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
            const i = navigate(
              e,
              buttons.findIndex((b) => b === e.target),
              buttons.length,
            );
            if (i !== undefined) buttons[i]?.focus();
          }}
        >
          {items
            ? items.map((item) => (
                <Button
                  role="menuitem"
                  tabIndex={-1}
                  key={item.label}
                  onClick={() => {
                    close();
                    item.run();
                  }}
                >
                  {item.label}
                </Button>
              ))
            : children}
        </div>
      )}
    </>
  );
}
export function Menu(props: Actions) {
  return <Popover {...props} />;
}
export function ContextMenu(props: Actions & { children: ReactNode }) {
  return <Popover {...props} context />;
}
