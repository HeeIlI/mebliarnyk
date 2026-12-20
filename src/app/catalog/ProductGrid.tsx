import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { CatalogProduct } from '@/catalog';
import { formatMoney, mmToCm, type Point } from '@/domain';
import { useDocumentStore, useTransientStore } from '@/state';
import { Button, Icon, type IconName } from '@/ui';
import { FurnitureArt } from '../FurnitureArt';
import { presets } from '../inputs';

const row = 220;
const mime = 'application/x-mebliarnyk-item';
type Drag = { item: CatalogProduct; epoch: number; level: string | null };

export function ProductGrid({
  items,
  choose,
}: {
  items: CatalogProduct[];
  choose: (item: CatalogProduct, position?: Point) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [start, setStart] = useState(0);
  const drag = useRef<Drag | undefined>(undefined);
  const first = Math.max(0, start - 1) * 2;
  useEffect(() => {
    function accepts(e: DragEvent) {
      return (
        drag.current &&
        e.dataTransfer?.types.includes(mime) &&
        e.target instanceof HTMLCanvasElement &&
        e.target.closest('.plan-editor')
      );
    }
    function over(e: DragEvent) {
      if (accepts(e)) e.preventDefault();
    }
    function drop(e: DragEvent) {
      if (!accepts(e) || !drag.current) return;
      e.preventDefault();
      const { item, epoch, level } = drag.current;
      drag.current = undefined;
      const { clientX, clientY } = e;
      void import('@/editor2d').then(({ clientToWorld }) => {
        if (
          !viewport.current ||
          epoch !== useDocumentStore.getState().epoch ||
          level !== useTransientStore.getState().activeLevelId
        )
          return;
        const p = clientToWorld(clientX, clientY);
        if (p) choose(item, p);
      });
    }
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [choose]);

  function navigate(e: KeyboardEvent, index: number) {
    const list = viewport.current;
    if (!list) return;
    const targets: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 2,
      ArrowDown: index + 2,
      Home: 0,
      End: items.length - 1,
    };
    const target = targets[e.key];
    if (target === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const next = Math.min(items.length - 1, Math.max(0, target));
    const y = Math.floor(next / 2) * row;
    if (y < list.scrollTop || y + row > list.scrollTop + list.clientHeight) list.scrollTop = y;
    setStart(Math.floor(list.scrollTop / row));
    requestAnimationFrame(() =>
      list.querySelector<HTMLButtonElement>('[data-index="' + next + '"] button')?.focus(),
    );
  }
  return (
    <div
      className="products"
      ref={viewport}
      onScroll={(e) => setStart(Math.floor(e.currentTarget.scrollTop / row))}
    >
      <div style={{ height: Math.ceil(items.length / 2) * row, position: 'relative' }}>
        {items.slice(first, first + 14).map((item, i) => {
          const index = first + i;
          const complete = !!(item.widthMm && item.depthMm && item.heightMm);
          return (
            <article
              key={item.id}
              data-index={index}
              draggable={complete}
              style={{
                top: Math.floor(index / 2) * row,
                left: index % 2 ? '51%' : '0',
                height: row - 6,
              }}
              onDragStart={(e) => {
                if (!complete || e.target !== e.currentTarget) {
                  e.preventDefault();
                  return;
                }
                drag.current = {
                  item,
                  epoch: useDocumentStore.getState().epoch,
                  level: useTransientStore.getState().activeLevelId,
                };
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData(mime, item.id);
              }}
              onDragEnd={() => {
                drag.current = undefined;
              }}
            >
              {presets.some((p) => p.categoryId === item.categoryId) ? (
                <FurnitureArt kind={item.categoryId} />
              ) : (
                <Icon name={item.kind === 'generic' ? (item.categoryId as IconName) : 'cube'} />
              )}
              <h3 title={item.name}>{item.name}</h3>
              <p>
                {[item.widthMm, item.depthMm, item.heightMm]
                  .map((n) => (n === undefined ? '?' : mmToCm(n).toLocaleString('uk-UA')))
                  .join('×')}{' '}
                см
              </p>
              <p>{item.kind === 'generic' ? 'Типова модель' : 'Умовна 3D-модель'}</p>
              <strong>
                {item.unitPriceMinor !== undefined && item.currency
                  ? formatMoney(item.unitPriceMinor, item.currency)
                  : 'Ціна невідома'}
              </strong>
              {item.observedAt && (
                <p>{new Date(item.observedAt).toLocaleDateString('uk-UA', { timeZone: 'UTC' })}</p>
              )}
              {item.productUrl && (
                <a
                  href={item.productUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.name + ' на сайті ' + item.retailer}
                >
                  {item.retailer} ↗
                </a>
              )}
              <Button
                className="primary"
                icon="plus"
                aria-label={'Додати ' + item.name}
                onClick={() => choose(item)}
                onKeyDown={(e) => navigate(e, index)}
              >
                Додати
              </Button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
