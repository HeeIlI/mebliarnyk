import { useEffect, useRef, useState } from 'react';
import { redo, undo, useDocumentStore, useTransientStore } from '@/state';
import { Button, Dialog } from '@/ui';
import {
  activateMode,
  activateTool,
  openCatalog,
  modeShortcuts,
  shortcuts,
} from './hotkeys/hotkeys';

type Command = { label: string; keys?: string; run: () => void; disabled?: boolean };
const ui = useTransientStore.getState;

function matches(label: string, query: string) {
  let offset = 0;
  const text = label.toLocaleLowerCase('uk');
  for (const character of query) {
    const index = text.indexOf(character, offset);
    if (index < 0) return false;
    offset = index + 1;
  }
  return true;
}

export function CommandPalette({
  close,
  showKeys,
  recent,
  remember,
}: {
  close: () => void;
  showKeys?: () => void;
  recent: string[];
  remember?: (label: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, select] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(), []);
  const canUndo = useDocumentStore((s) => s.canUndo);
  const canRedo = useDocumentStore((s) => s.canRedo);
  const commands: Command[] = [
    ...shortcuts
      .filter(([id]) => id === 'catalog')
      .map(([, keys, label]) => ({ label, keys, run: openCatalog })),
    ...modeShortcuts.map(([mode, keys, label]) => ({ label, keys, run: () => activateMode(mode) })),
    ...(
      [
        ['Стіна', 'W', 'wall'],
        ['Кімната', 'R', 'room'],
        ['Двері', 'D', 'door'],
        ['Вікно', 'N', 'window'],
        ['Проріз', 'P', 'passage'],
      ] as const
    ).map(([label, keys, tool]) => ({
      label,
      keys,
      run: () => {
        activateMode('build');
        activateTool(tool);
      },
    })),
    { label: 'Вибір', keys: 'V', run: () => activateTool('select') },
    { label: 'Лінійка', keys: 'M', run: () => activateTool('measure') },
    {
      label: 'Зона стелі',
      run: () => {
        activateMode('ceiling');
        activateTool('ceiling-zone');
      },
    },
    { label: 'Вигляд 2D', run: () => ui().setViewMode('2d') },
    { label: 'Вигляд 2D + 3D', run: () => ui().setViewMode('split') },
    { label: 'Вигляд 3D', run: () => ui().setViewMode('3d') },
    { label: 'Скасувати дію', keys: 'Ctrl+Z', disabled: !canUndo, run: undo },
    { label: 'Повторити дію', keys: 'Ctrl+Y', disabled: !canRedo, run: redo },
  ];
  if (showKeys) commands.push({ label: 'Гарячі клавіші', keys: '?', run: showKeys });
  const needle = query.trim().toLocaleLowerCase('uk').replaceAll(/\s/g, '');
  const results = commands.filter(({ label, disabled }) => !disabled && matches(label, needle));
  if (!needle) {
    const rank = (label: string) =>
      recent.includes(label) ? recent.indexOf(label) : recent.length;
    results.sort((a, b) => rank(a.label) - rank(b.label));
  }
  function run(command: Command | undefined) {
    if (!command) return;
    remember?.(command.label);
    close();
    command.run();
  }
  return (
    <Dialog title="Палітра команд" close={close}>
      <form
        className="command-palette"
        onSubmit={(event) => {
          event.preventDefault();
          run(results[chosen]);
        }}
      >
        <input
          ref={search}
          aria-label="Пошук команд"
          placeholder="Пошук команд"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            select(0);
          }}
          onKeyDown={(event) => {
            if (!results.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            const next =
              (chosen + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
            select(next);
            event.currentTarget.form
              ?.querySelectorAll('li')
              [next]?.scrollIntoView({ block: 'nearest' });
          }}
        />
        <ul aria-label="Команди">
          {results.map((command, index) => (
            <li key={command.label} data-current={index === chosen}>
              <Button onClick={() => run(command)}>
                {command.label}
                {command.keys && <kbd>{command.keys}</kbd>}
              </Button>
            </li>
          ))}
        </ul>
        {!results.length && <p role="status">Команд не знайдено.</p>}
      </form>
    </Dialog>
  );
}
