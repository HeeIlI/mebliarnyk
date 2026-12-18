import {
  Component,
  useEffect,
  useLayoutEffect,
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
