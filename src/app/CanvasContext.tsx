import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Point } from '@/domain';
import { loadCatalog, snapshot, type CatalogProduct } from '@/catalog';
import { wallAxis, wallFaceSnap } from '@/geometry';
import {
  commandMessages,
  deleteFurniture,
  deleteWalls,
  duplicateFurniture,
  getDocument,
  placeSelection,
  renameRoom,
  setFurnitureHidden,
  setFurnitureLocked,
  splitWall,
  updateFurniture,
  updateRoom,
  updateWall,
  useDocumentStore,
  type CommandResult,
} from '@/state';
import { Button } from '@/ui';

export type CanvasContextTarget = {
  type: 'furniture' | 'wall' | 'room';
  id: string;
  screen: Point;
  point?: Point;
};
const floorMaterials = [
  ['wood-floor', 'Дерев’яна підлога'],
  ['herringbone-parquet', 'Паркет ялинкою'],
  ['stone-tiles', 'Кам’яна плитка'],
  ['terrazzo-tiles', 'Терацо'],
] as const;

export function CanvasContext({
  target,
  close,
}: {
  target: CanvasContextTarget;
  close: () => void;
}) {
  const { type, id, point, screen } = target;
  const item = useDocumentStore((s) => (type === 'furniture' ? s.doc.furniture[id] : undefined));
  const wall = useDocumentStore((s) => (type === 'wall' ? s.doc.walls[id] : undefined));
  const room = useDocumentStore((s) => (type === 'room' ? s.doc.rooms[id] : undefined));
  const popup = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState(false);
  const [floor, setFloor] = useState(false);
  const [products, setProducts] = useState<CatalogProduct[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const previous = document.activeElement;
    popup.current?.querySelector('button')?.focus();
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !popup.current?.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape, true);
      if (previous instanceof HTMLElement && document.activeElement === document.body)
        previous.focus();
    };
  }, [close]);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (edit) field.current?.select();
  }, [edit]);

  function finish(result: CommandResult) {
    if (result.ok) close();
    else setError(commandMessages[result.reason]);
  }
  function cut(at: Point) {
    const [a, b] = wallAxis(getDocument(), id);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const offset = Math.round(((at.x - a.x) * dx + (at.y - a.y) * dy) / length);
    finish(splitWall(id, offset));
  }
  function moveToWall() {
    if (!item) return;
    const snap = wallFaceSnap(getDocument(), item, Infinity);
    if (snap) finish(placeSelection({ [id]: snap.position }, { [id]: snap.rotationDeg }));
    else setError('Немає стіни, до якої можна вирівняти цей предмет.');
  }
  async function findProducts() {
    if (!item) return;
    setLoading(true);
    setError('');
    try {
      const { items } = await loadCatalog();
      const options = items.filter(
        (product) =>
          product.categoryId === item.categoryId &&
          product.id !== item.product?.productId &&
          product.widthMm !== undefined &&
          product.depthMm !== undefined &&
          product.heightMm !== undefined,
      );
      if (options.length) setProducts(options);
      else setError('У каталозі немає іншого товару цієї категорії з відомими габаритами.');
    } catch {
      setError('Не вдалося завантажити каталог.');
    } finally {
      setLoading(false);
    }
  }
  function replaceProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const chosen = new FormData(event.currentTarget).get('product');
    const product = products?.find(({ id }) => id === chosen);
    if (!product) return;
    finish(
      updateFurniture(id, {
        name: product.name,
        product: snapshot(product),
        widthMm: product.widthMm,
        depthMm: product.depthMm,
        heightMm: product.heightMm,
      }),
    );
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = field.current?.value.trim();
    if (!value) return;
    if (wall) finish(updateWall(id, { thicknessMm: Number(value) }));
    if (room) finish(renameRoom(id, value));
  }
  if (!item && !wall && !room) return null;
  return (
    <div
      ref={popup}
      className="canvas-context"
      role="dialog"
      aria-label="Дії з об’єктом"
      style={{
        left: `min(${screen.x}px, calc(100vw - 235px))`,
        top: `clamp(8px, ${screen.y}px, calc(100dvh - 320px))`,
      }}
    >
      {item && (
        <>
          <Button onClick={() => finish(duplicateFurniture(id))}>Дублювати</Button>
          <Button
            disabled={item.locked}
            onClick={() => finish(updateFurniture(id, { rotationDeg: item.rotationDeg + 90 }))}
          >
            Повернути на 90°
          </Button>
          <Button disabled={item.locked} onClick={moveToWall}>
            До стіни
          </Button>
          {!products && (
            <Button disabled={loading || item.locked} onClick={() => void findProducts()}>
              Замінити товар
            </Button>
          )}
          <Button onClick={() => finish(setFurnitureLocked(id, !item.locked))}>
            {item.locked ? 'Розблокувати' : 'Заблокувати'}
          </Button>
          <Button onClick={() => finish(setFurnitureHidden(id, !item.hidden))}>
            {item.hidden ? 'Показати' : 'Приховати'}
          </Button>
          <Button disabled={item.locked} onClick={() => finish(deleteFurniture(id))}>
            Видалити предмет
          </Button>
        </>
      )}
      {wall && (
        <>
          {point && <Button onClick={() => cut(point)}>Розрізати тут</Button>}
          {!edit && <Button onClick={() => setEdit(true)}>Змінити товщину</Button>}
          <Button onClick={() => finish(deleteWalls([id]))}>Видалити стіну</Button>
        </>
      )}
      {room && !edit && !floor && (
        <>
          <Button onClick={() => setEdit(true)}>Перейменувати кімнату</Button>
          <Button onClick={() => setFloor(true)}>Матеріал підлоги</Button>
        </>
      )}
      {room && floor && (
        <form
          className="editor-form"
          onSubmit={(event) => {
            event.preventDefault();
            const selected = new FormData(event.currentTarget).get('material');
            const material = floorMaterials.find(([id]) => id === selected);
            if (material) finish(updateRoom(id, { floorMaterialId: material[0] }));
          }}
        >
          <label>
            Матеріал підлоги
            <select name="material" defaultValue={room.floorMaterialId ?? 'wood-floor'}>
              {floorMaterials.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Button className="primary" type="submit">
            Застосувати
          </Button>
        </form>
      )}
      {products && (
        <form className="editor-form" onSubmit={replaceProduct}>
          <label>
            Товар
            <select name="product">
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          <Button className="primary" type="submit">
            Замінити
          </Button>
        </form>
      )}
      {edit && (
        <form className="editor-form" onSubmit={submit}>
          <label>
            {wall ? 'Товщина стіни, мм' : 'Назва кімнати'}
            <input
              ref={field}
              type={wall ? 'number' : 'text'}
              defaultValue={wall?.thicknessMm ?? room?.name}
              required
            />
          </label>
          <Button className="primary" type="submit">
            Застосувати
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
