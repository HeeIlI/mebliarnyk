import { useMemo } from 'react';
import { computeBudget } from '@/budget';
import { formatMoney } from '@/domain';
import { useDocumentStore } from '@/state';
import { Icon, Panel } from '@/ui';

function useBudget() {
  const furniture = useDocumentStore((s) => s.doc.furniture);
  return useMemo(() => {
    const budget = computeBudget({ furniture });
    const totals = Object.entries(budget.totalsByCurrency).map(([code, n]) => formatMoney(n, code));
    return { ...budget, furniture, totals };
  }, [furniture]);
}
export function BudgetTotal() {
  const { totals, unknownPriceIds } = useBudget();
  return (
    <span className="status-budget" title={totals.join(' + ')}>
      <Icon name="budget" />
      <span>
        {totals.length ? totals.join(' + ') : '—'}
        {unknownPriceIds.length > 0 && ` · Без ціни: ${unknownPriceIds.length}`}
      </span>
    </span>
  );
}
export function Budget() {
  const { lines, totals, unknownPriceIds: ids, furniture } = useBudget();
  return (
    <Panel title="Кошторис" icon="budget">
      {!lines.length && !ids.length ? (
        <p className="hint">Поки що порожньо</p>
      ) : (
        <>
          {lines.map((l) => (
            <div className="pair money" key={l.id}>
              <span>
                {l.name}
                {l.quantity > 1 && ' × ' + l.quantity}
              </span>
              <strong>{formatMoney(l.totalMinor, l.currency)}</strong>
            </div>
          ))}
          {totals.length > 0 && (
            <>
              <div className="pair sum">
                Разом <strong>{totals.join(' + ')}</strong>
              </div>
              <small className="hint">Ціни тестового каталогу умовні.</small>
            </>
          )}
          {!!ids.length && (
            <>
              <h3>Ціна невідома</h3>
              <ul className="unknown">
                {ids.map((id) => (
                  <li key={id}>{furniture[id]?.name}</li>
                ))}
              </ul>
              <p className="warning">Сума неповна. Без ціни — {ids.length}.</p>
            </>
          )}
        </>
      )}
    </Panel>
  );
}
