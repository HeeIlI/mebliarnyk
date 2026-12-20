import { useEffect, useState, type ContextType } from 'react';
import { Button, Dialog, IconButton } from '@/ui';
import { commandMessages, getDocument, type CommandResult } from '@/state';
import type { Projects } from './projects';

type Workspace = NonNullable<ContextType<typeof Projects>>;
type List = Awaited<ReturnType<Workspace['db']['listProjects']>>;

export function ProjectManager({
  tabs,
  db,
  mode,
  close,
}: Pick<Workspace, 'tabs' | 'db'> & {
  mode: 'projects' | 'actions' | 'rename';
  close: () => void;
}) {
  const [rows, setRows] = useState<List>([]);
  const [query, search] = useState('');
  const [error, fail] = useState('');
  const [remove, confirm] = useState('');
  const [rename, edit] = useState(mode === 'rename');
  const { tabs: items, activeTabId } = tabs.getState();
  const current = getDocument();
  const done = (r: CommandResult) => (r.ok ? close() : fail(commandMessages[r.reason]));
  useEffect(() => {
    if (mode !== 'projects') return;
    void db
      .flush()
      .then(() => db.listProjects())
      .then(setRows)
      .catch(() => fail('Не вдалося завантажити список проєктів.'));
  }, [db, mode]);
  async function erase(id: string) {
    try {
      if (!(await db.deleteProject(id))) return fail('Закрийте проєкт перед видаленням.');
      setRows((old) => old.filter((row) => row.id !== id));
      confirm('');
    } catch {
      fail('Не вдалося видалити проєкт.');
    }
  }
  const filtered = rows.filter((row) =>
    (row.name + ' ' + (row.variantName ?? '')).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const families = Array.from(new Set(filtered.map((row) => row.familyId)));
  return (
    <Dialog title={mode === 'projects' ? 'Відкрити проєкт' : 'Дії вкладки'} close={close}>
      {error && <p role="alert">{error}</p>}
      {rename ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get('name');
            if (typeof value === 'string') done(tabs.renameVariant(value));
          }}
        >
          <label>
            Назва варіанта
            <input required name="name" maxLength={80} defaultValue={current.variantName} />
          </label>
          <footer>
            <button className="primary">Застосувати</button>
          </footer>
        </form>
      ) : mode === 'actions' ? (
        <>
          <p>
            {current.name} {current.variantName}
          </p>
          <div className="project-actions">
            <Button icon="copy" onClick={() => void tabs.duplicateAsVariant('Копія').then(done)}>
              Дублювати як варіант
            </Button>
            <Button icon="edit" onClick={() => edit(true)}>
              Перейменувати
            </Button>
            <Button icon="download" onClick={() => void import('./files').then((m) => m.backup())}>
              Експортувати
            </Button>
            <Button onClick={() => void tabs.closeTab(activeTabId).then(done)}>
              Закрити вкладку
            </Button>
            <Button
              disabled={items.length < 2}
              onClick={() => {
                for (const item of items)
                  if (item.tabId !== activeTabId) void tabs.closeTab(item.tabId);
                close();
              }}
            >
              Закрити інші
            </Button>
          </div>
        </>
      ) : (
        <>
          <p>Усі вкладки</p>
          <div className="project-actions">
            {items.map(({ tabId }) => {
              const doc = tabs.document(tabId);
              return (
                <Button
                  key={tabId}
                  aria-pressed={tabId === activeTabId}
                  onClick={() => void tabs.switchTab(tabId).then(done)}
                >
                  {doc?.name} {doc?.variantName}
                </Button>
              );
            })}
          </div>
          <p>
            <input
              type="search"
              aria-label="Пошук проєктів"
              placeholder="Пошук проєктів"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </p>
          {families.map((family) => (
            <section key={family}>
              <strong>
                Варіантів у проєкті · {rows.filter((r) => r.familyId === family).length}
              </strong>
              {filtered
                .filter((r) => r.familyId === family)
                .map((row) => (
                  <div className="pair project-entry" key={row.id}>
                    <Button onClick={() => void tabs.openProject(row.id).then(done)}>
                      {row.name} {row.variantName}
                    </Button>
                    <time>{new Date(row.updatedAt).toLocaleDateString('uk-UA')}</time>
                    {remove === row.id ? (
                      <>
                        <Button onClick={() => void erase(row.id)}>Підтвердити видалення</Button>
                        <Button onClick={() => confirm('')}>Скасувати</Button>
                      </>
                    ) : (
                      <IconButton
                        disabled={items.some((t) => t.projectId === row.id)}
                        icon="trash"
                        label={'Видалити ' + row.name}
                        onClick={() => confirm(row.id)}
                      />
                    )}
                  </div>
                ))}
            </section>
          ))}
          <footer>
            <Button
              onClick={() => {
                close();
                document
                  .querySelector<HTMLInputElement>('input[aria-label="Файл проєкту"]')
                  ?.click();
              }}
            >
              Імпорт файлу
            </Button>
          </footer>
        </>
      )}
    </Dialog>
  );
}
