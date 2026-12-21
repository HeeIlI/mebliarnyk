import type { initPersistence } from '@/persistence';
import { newId, parseProjectDocument, type ProjectDocument } from '@/domain';
import { LeftPanels, RightPanels, BudgetTotal } from './Panels';
import { lazy, Suspense } from 'react';
const Editor2D = lazy(async () => {
  const [editor, { savePlanImage, getBlobUrl }] = await Promise.all([
    import('@/editor2d'),
    import('@/persistence'),
  ]);
  editor.configurePlanImages({ savePlanImage, getBlobUrl });
  return { default: editor.Editor2D };
});
import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import {
  commandMessages,
  getDocument,
  onCommit,
  preferences,
  usePreferences,
  replaceDocument,
  useTransientStore,
} from '@/state';
import { Boundary, Button, Toast } from '@/ui';
import {
  activateMode,
  activateTool,
  guardSelection,
  handleKey,
  modeShortcuts,
  shortcuts,
} from './hotkeys/hotkeys';
import { Projects, openWorkspace } from './projects';
import { Toolbar } from './Toolbar';
import { StatusBar } from './StatusBar';
import { LevelControls } from './LevelControls';
import type { CanvasContextTarget } from './CanvasContext';
import { onDesktopClose } from './desktop';
import { UpdateNotice } from './UpdateNotice';
import './app.css';

const ui = useTransientStore.getState;
const CanvasContext = lazy(() =>
  import('./CanvasContext').then((module) => ({ default: module.CanvasContext })),
);
const dismiss = () => ui().notify('');
const modeTools = {
  build: ['select', 'wall', 'room', 'door', 'window', 'passage', 'measure'],
  furnish: ['select', 'measure'],
  ceiling: ['select', 'ceiling-zone', 'measure'],
} as const;
const toolIcons = { passage: 'opening', measure: 'ruler', 'ceiling-zone': 'zone' } as const;

function Tools() {
  const mode = useTransientStore((s) => s.mode);
  const tool = useTransientStore((s) => s.tool);
  return (
    <>
      <div className="tools editor-modes" role="group" aria-label="Режим редагування">
        {modeShortcuts.map(([value, key, label]) => (
          <Button
            key={value}
            icon={value}
            aria-label={label}
            aria-pressed={mode === value}
            aria-keyshortcuts={key}
            onClick={() => activateMode(value)}
          >
            <span data-key={key}>{label}</span>
          </Button>
        ))}
      </div>
      <div className="tools" role="group" aria-label="Інструменти режиму">
        {modeTools[mode].map((value) => {
          const entry = shortcuts.find(([id]) => id === (value === 'room' ? 'rotate' : value));
          const label = value === 'room' ? 'Кімната' : entry?.[2];
          return (
            <Button
              key={value}
              icon={
                value === 'passage' || value === 'measure' || value === 'ceiling-zone'
                  ? toolIcons[value]
                  : value
              }
              aria-label={label}
              aria-pressed={tool === value}
              aria-keyshortcuts={entry?.[1]}
              onClick={() => activateTool(value !== 'room' && tool === value ? 'select' : value)}
            >
              <span data-key={entry?.[1]}>{label}</span>
            </Button>
          );
        })}
      </div>
    </>
  );
}
function Workspace({
  plan,
  scene,
  feedback,
}: {
  plan?: ReactNode;
  scene?: ReactNode;
  feedback: string;
}) {
  const mode = useTransientStore((s) => s.viewMode);
  const [ratio, setRatio] = useState(50);
  const [context, setContext] = useState<CanvasContextTarget & { view: '2d' | '3d' }>();
  const closeContext = useCallback(() => setContext(undefined), []);
  useEffect(
    () =>
      useTransientStore.subscribe((next, prev) => {
        if (
          next.activeLevelId !== prev.activeLevelId ||
          next.selection !== prev.selection ||
          next.viewMode !== prev.viewMode
        )
          closeContext();
      }),
    [closeContext],
  );
  const resize = (n: number) => setRatio(Math.min(80, Math.max(20, n)));
  const split = mode === 'split';
  async function openCanvasMenu(event: ReactMouseEvent, view: '2d' | '3d') {
    const canvas = event.target;
    if (!(canvas instanceof HTMLCanvasElement)) return;
    event.preventDefault();
    const level = ui().activeLevelId;
    const screen = { x: event.clientX, y: event.clientY };
    const hit =
      view === '3d'
        ? (await import('@/scene3d')).pickSceneAt(canvas, screen.x, screen.y)
        : await import('@/editor2d').then(({ pickAt, clientToWorld }) => {
            const target = pickAt(screen.x, screen.y);
            if (target) return { ...target, point: clientToWorld(screen.x, screen.y) };
          });
    if (!canvas.isConnected || ui().activeLevelId !== level) return;
    if (hit?.type === 'furniture' || hit?.type === 'wall' || hit?.type === 'room') {
      ui().select([hit.id]);
      setContext({ id: hit.id, type: hit.type, point: hit.point, screen, view });
    }
  }
  function keyboardMenu(event: ReactKeyboardEvent, view: '2d' | '3d') {
    if (
      event.target !== event.currentTarget ||
      !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
    )
      return;
    if (ui().selection.length !== 1) return;
    const id = ui().selection[0];
    if (!id) return;
    const doc = getDocument();
    const type = doc.furniture[id]
      ? 'furniture'
      : doc.walls[id]
        ? 'wall'
        : doc.rooms[id]
          ? 'room'
          : undefined;
    if (!type) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    setContext({
      type,
      id,
      view,
      screen: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    });
  }
  return (
    <main className="workspace">
      {mode !== '3d' && (
        <div
          className="view"
          style={{ flex: split ? ratio : 1 }}
          tabIndex={0}
          aria-label="Полотно 2D"
          onPointerDownCapture={(event) => {
            if (!(event.target instanceof HTMLCanvasElement)) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            event.currentTarget.style.setProperty(
              '--feedback-x',
              `${event.clientX - bounds.left}px`,
            );
            event.currentTarget.style.setProperty(
              '--feedback-y',
              `${event.clientY - bounds.top}px`,
            );
          }}
          onContextMenu={(event) => void openCanvasMenu(event, '2d')}
          onKeyDown={(event) => keyboardMenu(event, '2d')}
        >
          <Boundary>{plan}</Boundary>
          {feedback && (
            <p className="canvas-feedback" role="alert">
              {feedback}
            </p>
          )}
        </div>
      )}
      {split && (
        <div
          role="separator"
          aria-label="Ширина плану"
          aria-orientation="vertical"
          aria-valuenow={Math.round(ratio)}
          aria-valuemin={20}
          aria-valuemax={80}
          tabIndex={0}
          onKeyDown={(e) => {
            if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
              e.preventDefault();
              resize(ratio + (e.key === 'ArrowRight' ? 5 : -5));
            }
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            const box = e.currentTarget.parentElement?.getBoundingClientRect();
            if (box && e.currentTarget.hasPointerCapture(e.pointerId))
              resize(((e.clientX - box.left) / box.width) * 100);
          }}
        />
      )}
      {mode !== '2d' && (
        <div
          className="view"
          style={{ flex: split ? 100 - ratio : 1 }}
          tabIndex={0}
          aria-label="Полотно 3D"
          onContextMenu={(event) => void openCanvasMenu(event, '3d')}
          onKeyDown={(event) => keyboardMenu(event, '3d')}
        >
          <Boundary>{scene}</Boundary>
        </div>
      )}
      <LevelControls />
      {context && (split || mode === context.view) && (
        <Suspense>
          <CanvasContext target={context} close={closeContext} />
        </Suspense>
      )}
    </main>
  );
}
export function Shell({
  plan,
  scene,
  left,
  right,
  total,
  children,
}: {
  children?: ReactNode;
  plan?: ReactNode;
  scene?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  total?: ReactNode;
}) {
  const savedWidth = usePreferences((s) => s.inspectorWidth);
  const [dragWidth, setDragWidth] = useState<number>();
  const inspectorWidth = dragWidth ?? savedWidth;
  function resizeInspector(width: number) {
    const theme =
      document.documentElement.dataset.theme ??
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    preferences.update({
      inspectorWidth: Math.max(240, Math.min(420, width)),
      theme: theme === 'dark' ? 'dark' : 'light',
    });
  }
  useEffect(() => {
    function applyTheme() {
      document.documentElement.dataset.theme = preferences.getState().theme;
    }
    try {
      if (localStorage.getItem('mebliarnyk.prefs.v1')) applyTheme();
    } catch {
      // Follow the system colour scheme until a preference is chosen.
    }
    return preferences.subscribe(applyTheme);
  }, []);
  const [workspace, setWorkspace] = useState<Awaited<ReturnType<typeof openWorkspace>>>();
  const [failedToLoad, fail] = useState(false);
  const [conflict, warn] = useState(false);
  const message = useTransientStore((s) => s.message);
  const view = useTransientStore((s) => s.viewMode);
  const feedback =
    plan && view !== '3d' && Object.values(commandMessages).some((text) => text === message)
      ? message
      : '';
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(dismiss, 9000);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  useEffect(() => {
    let current = true;
    let stop: (() => void) | undefined;
    let db: ReturnType<typeof initPersistence> | undefined;
    const loading = import('@/persistence').then(({ initPersistence }) => {
      if (!current) return;
      db = initPersistence({
        getDocument,
        onCommit,
        replaceDocument,
        setSaveStatus: ui().setSaveStatus,
        notify: ui().notify,
        onConflict: () => warn(true),
      });
      return openWorkspace(db);
    });
    void loading.then(
      (result) => {
        if (!current) result?.stop();
        else {
          stop = result?.stop;
          setWorkspace(result);
        }
      },
      () => {
        if (current) fail(true);
      },
    );
    const failed = () => ui().notify('Сталася помилка. Перевірте зміни та експортуйте проєкт.');
    const detach = onDesktopClose(async () => {
      await loading;
      return db?.flush() ?? false;
    });
    window.addEventListener('error', failed);
    window.addEventListener('unhandledrejection', failed);
    window.addEventListener('keydown', guardSelection, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      current = false;
      stop?.();
      db?.dispose();
      detach();
      window.removeEventListener('error', failed);
      window.removeEventListener('unhandledrejection', failed);
      window.removeEventListener('keydown', guardSelection, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);
  if (failedToLoad)
    return (
      <div className="problem" role="alert">
        Не вдалося відкрити проєкт.<Button onClick={() => location.reload()}>Повторити</Button>
      </div>
    );
  if (!workspace) return <div className="problem">Відкриваю проєкт…</div>;
  return (
    <div className="app">
      <Projects value={workspace}>
        <Toolbar />
        {children}
      </Projects>
      <p className="narrow-notice">
        Для зручного редагування розширте вікно до 1280 пікселів або зменште масштаб браузера.
      </p>
      <UpdateNotice />
      {conflict && (
        <div className="conflict">
          Проєкт відкрито в іншій вкладці. Зміни тут можуть перезаписати іншу вкладку
          <Button onClick={() => location.reload()}>Перезавантажити</Button>
        </div>
      )}
      <div className="workbench">
        <aside aria-label="Інструменти">
          <Tools />
          {left}
        </aside>
        <Workspace plan={plan} scene={scene} feedback={feedback} />
        <div
          role="separator"
          aria-label="Ширина інспектора"
          aria-orientation="vertical"
          aria-valuenow={inspectorWidth}
          aria-valuemin={240}
          aria-valuemax={420}
          tabIndex={0}
          onKeyDown={(event) => {
            const widths: Record<string, number> = {
              ArrowLeft: inspectorWidth + 10,
              ArrowRight: inspectorWidth - 10,
              Home: 240,
              End: 420,
            };
            const next = widths[event.key];
            if (next === undefined) return;
            event.preventDefault();
            resizeInspector(next);
          }}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={(event) => {
            const grip = event.currentTarget;
            if (!grip.hasPointerCapture(event.pointerId)) return;
            const box = grip.parentElement?.getBoundingClientRect();
            if (box)
              setDragWidth(
                Math.max(
                  240,
                  Math.min(420, Math.round(box.right - event.clientX - grip.offsetWidth / 2)),
                ),
              );
          }}
          onLostPointerCapture={() => {
            if (dragWidth !== undefined) resizeInspector(dragWidth);
            setDragWidth(undefined);
          }}
        />
        <aside aria-label="Панелі проєкту" style={{ width: inspectorWidth }}>
          {right}
        </aside>
      </div>
      <StatusBar total={total} />
      <Toast message={feedback ? '' : message} close={dismiss} />
    </div>
  );
}
const Viewport3D = lazy(() => import('@/scene3d'));
const ExampleDialog = lazy(() =>
  import('./Dialogs').then((module) => ({ default: module.Dialogs })),
);
export function App() {
  const [example, setExample] = useState<ProjectDocument>();
  async function openExample() {
    try {
      const { default: json } = await import('../../fixtures/v1/apartment-2-levels.json');
      const result = parseProjectDocument(json);
      if (result.ok) setExample({ ...result.value, id: newId() });
      else ui().notify('Не вдалося прочитати приклад.');
    } catch {
      ui().notify('Не вдалося відкрити приклад.');
    }
  }
  return (
    <>
      <Shell
        left={<LeftPanels />}
        right={<RightPanels />}
        total={
          <Boundary>
            <BudgetTotal />
          </Boundary>
        }
        plan={
          <Suspense fallback={<div className="problem">Відкриваю план…</div>}>
            <Editor2D openExample={() => void openExample()} />
          </Suspense>
        }
        scene={
          <Suspense fallback={<div className="problem">Завантажую 3D…</div>}>
            <Viewport3D />
          </Suspense>
        }
      >
        {example && (
          <Suspense>
            <ExampleDialog dialog={example} close={() => setExample(undefined)} />
          </Suspense>
        )}
      </Shell>
    </>
  );
}
