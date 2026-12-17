import { mmToCm, type Point } from '@/domain';
export function WallLengthInput({
  at,
  lengthMm,
  onSubmit,
  onClose,
}: {
  at: Point;
  lengthMm: number;
  onSubmit: (text: string) => boolean;
  onClose: () => void;
}) {
  return (
    <form
      className="plan-wall-length"
      style={{ left: at.x, top: at.y }}
      onSubmit={(event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get('length');
        if (typeof value === 'string' && onSubmit(value)) onClose();
      }}
    >
      <label>
        Довжина, см
        <input
          name="length"
          inputMode="decimal"
          defaultValue={String(mmToCm(lengthMm))}
          autoFocus
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              onClose();
            }
          }}
        />
      </label>
    </form>
  );
}
