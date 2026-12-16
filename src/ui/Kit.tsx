import {
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
const paths = {
  undo: 'M9 5 3 11l6 6 M3 11h11q7 0 7 8',
  redo: 'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
  plus: 'M5 12h14M12 5v14',
  upload: 'M12 16V3M7 8l5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v13M7 11l5 5 5-5M4 15v5h16v-5',
  select: 'M4 3l16 10-7 1-3 7z',
  room: 'M5 4h14v16H5zM3 4h4M5 2v4M17 20h4M19 18v4',
  keys: 'M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M4 12l5 5L20 6',
  edit: 'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
  warn: 'M12 3 2 21h20z M12 10v4m0 3v.2',
  list: 'M4 6h.3M8 6h12M4 12h.3M8 12h12M4 18h.3M8 18h12',
  budget: 'M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6m-6 4h6',
  cube: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10',
};
type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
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
  commit: (s: string) => string | undefined;
  compact?: boolean;
  numeric?: boolean;
};
export function Field({ label, value, commit, compact, numeric }: FieldProps) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const cancel = useRef(false);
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
      {compact ? <Icon name="edit" /> : <span>{label}</span>}
      <input
        aria-label={label}
        inputMode={numeric ? 'decimal' : 'text'}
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
          if (e.key === 'Escape' || e.key === 'Enter') {
            cancel.current = e.key === 'Escape';
            e.currentTarget.blur();
          }
        }}
        onBlur={() => {
          const reason =
            !cancel.current && draft !== undefined && draft !== value ? commit(draft) : undefined;
          cancel.current = false;
          if (!reason) setDraft(undefined);
          setError(reason);
        }}
      />
      {error && <small role="alert">{error}</small>}
    </label>
  );
}
export function NumberField(props: FieldProps) {
  return <Field {...props} numeric />;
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
