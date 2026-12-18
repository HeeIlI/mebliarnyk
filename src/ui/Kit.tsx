import { measure, step, display, type Unit } from './measure';
import {
  Component,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
export type IconName =
  | 'undo'
  | 'redo'
  | 'plus'
  | 'upload'
  | 'download'
  | 'select'
  | 'room'
  | 'keys'
  | 'trash'
  | 'copy'
  | 'close'
  | 'check'
  | 'edit'
  | 'warn'
  | 'list'
  | 'budget'
  | 'cube'
  | 'build'
  | 'furnish'
  | 'ceiling'
  | 'wall'
  | 'door'
  | 'window'
  | 'opening'
  | 'underlay'
  | 'ruler'
  | 'zone'
  | 'light'
  | 'catalog'
  | 'floor'
  | 'point'
  | 'search'
  | 'bed'
  | 'sofa'
  | 'chair'
  | 'wardrobe'
  | 'table'
  | 'shelf'
  | 'dresser'
  | 'fridge'
  | 'stove'
  | 'washer'
  | 'bathtub'
  | 'toilet'
  | 'shower'
  | 'radiator'
  | 'rug'
  | 'curtain'
  | 'mirror'
  | 'plant'
  | 'lamp'
  | 'sofa-corner'
  | 'armchair'
  | 'pouf'
  | 'bunk-bed'
  | 'kids-bed'
  | 'crib'
  | 'nightstand'
  | 'tv-stand'
  | 'sideboard'
  | 'kitchen-base'
  | 'kitchen-island'
  | 'wardrobe-sliding'
  | 'kitchen-wall'
  | 'kitchen-tall'
  | 'bookcase'
  | 'desk'
  | 'dining-table'
  | 'coffee-table'
  | 'office-chair'
  | 'bar-stool'
  | 'oven'
  | 'dishwasher'
  | 'sink-vanity'
  | 'wall-art'
  | 'lamp-floor'
  | 'lamp-table'
  | 'lamp-pendant'
  | 'lamp-chandelier'
  | 'lamp-track'
  | 'lamp-spot'
  | 'lamp-wall'
  | 'custom'
  | 'furniture'
  | 'node';
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <use href={`${import.meta.env.BASE_URL}icons.svg#${name}`} />
    </svg>
  );
}
export function Button({
  icon,
  children,
  ...props
}: ComponentProps<'button'> & { icon?: IconName }) {
  return (
    <button type="button" {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
export function IconButton({
  label,
  icon,
  ...props
}: { label: string; icon: IconName } & ComponentProps<'button'>) {
  return <Button icon={icon} aria-label={label} title={label} {...props} />;
}
export function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: IconName;
  children: ReactNode;
}) {
  return (
    <section className="panel" aria-label={title}>
      <h2>
        <Icon name={icon} />
        {title}
      </h2>
      {children}
    </section>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const previous = document.activeElement;
    el?.showModal();
    return () => {
      el?.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <IconButton label="Закрити" icon="close" onClick={close} />
      </header>
      {children}
    </dialog>
  );
}
export function Toast({ message, close }: { message: string; close: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(close, 9000);
    return () => clearTimeout(timer);
  }, [message, close]);
  return message ? (
    <div className="toast" aria-live="polite">
      {message}
      <IconButton label="Закрити" onClick={close} icon="close" />
    </div>
  ) : null;
}
type FieldProps = {
  label: string;
  value: string;
  commit: (s: string, mergeKey?: string) => string | undefined;
  compact?: boolean;
  unit?: Unit;
};
export function Field({ label, value, commit, compact, unit }: FieldProps) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const cancel = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; start: number; pointer: number; key: string } | undefined>(
    undefined,
  );
  const errorId = useId();
  function reset() {
    cancel.current = true;
    drag.current = undefined;
    input.current?.blur();
  }
  function save(text: string) {
    if (!unit) return commit(text);
    const n = measure(text, unit);
    if (n === undefined) return 'Перевірте вираз і одиниці.';
    const normalized = display(n);
    return normalized === value ? undefined : commit(normalized, drag.current?.key);
  }
  useEffect(() => {
    if (compact) return;
    function guard(e: PointerEvent) {
      if (e.target instanceof Element)
        cancel.current = !!e.target.closest('[data-selection],canvas');
    }
    document.addEventListener('pointerdown', guard, true);
    return () => document.removeEventListener('pointerdown', guard, true);
  }, [compact]);
  return (
    <label className={compact ? 'compact' : 'field'}>
      {compact ? (
        <Icon name="edit" />
      ) : (
        <span
          className={unit ? 'scrub' : undefined}
          onPointerDown={(e) => {
            if (!unit || e.button !== 0 || !e.isPrimary) return;
            e.preventDefault();
            const start = measure(draft ?? value, unit);
            input.current?.focus();
            if (start === undefined) return;
            drag.current = {
              x: e.clientX,
              start,
              pointer: e.pointerId,
              key: errorId + ':' + e.timeStamp,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.pointer !== e.pointerId) return;
            setError(undefined);
            setDraft(display(d.start + (e.clientX - d.x) * step(e)));
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            if (!d || d.pointer !== e.pointerId) return;
            if (e.clientX !== d.x) input.current?.blur();
            drag.current = undefined;
          }}
          onPointerCancel={reset}
        >
          {label}
        </span>
      )}
      <input
        aria-label={label}
        ref={input}
        aria-describedby={error ? errorId : undefined}
        value={draft ?? value}
        maxLength={80}
        aria-invalid={!!error}
        onFocus={() => {
          cancel.current = false;
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(undefined);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') reset();
          else if (e.key === 'Enter') e.currentTarget.blur();
          else if (unit && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            const n = measure(draft ?? value, unit);
            if (n !== undefined) {
              setError(undefined);
              setDraft(display(n + (e.key === 'ArrowUp' ? 1 : -1) * step(e)));
            }
          } else return;
          e.preventDefault();
        }}
        onBlur={() => {
          drag.current = undefined;
          const reason =
            !cancel.current && draft !== undefined && draft !== value ? save(draft) : undefined;
          cancel.current = false;
          if (!reason) setDraft(undefined);
          setError(reason);
        }}
      />
      {error && (
        <small id={errorId} role="alert">
          {error}
        </small>
      )}
    </label>
  );
}
export function NumberField(props: FieldProps) {
  return <Field unit="см" {...props} />;
}
export class Boundary extends Component<{ children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <div className="problem" role="alert">
        Щось пішло не так у цій панелі
        <Button onClick={() => this.setState({ failed: false })}>Спробувати ще раз</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
