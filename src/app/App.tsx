import type { initPersistence } from '@/persistence';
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
import { useEffect, useState, type ReactNode } from 'react';
import { getDocument, onCommit, replaceDocument, useTransientStore } from '@/state';
import { Boundary, Button, Toast } from '@/ui';
import { handleKey } from './hotkeys/hotkeys';
import { Toolbar } from './Toolbar';
import { StatusBar } from './StatusBar';
import { onDesktopClose } from './desktop';
import { UpdateNotice } from './UpdateNotice';
import './app.css';

const ui = useTransientStore.getState;
const dismiss = () => ui().notify('');
function Tools() {
  const tool = useTransientStore((s) => s.tool);
  function activate(t: 'room' | 'select') {
    if (ui().viewMode === '3d' && t === 'room') ui().setViewMode('2d');
    ui().setTool(t);
    dismiss();
  }
  return (
    <div className="tools">
      <Button icon="select" aria-pressed={tool === 'select'} onClick={() => activate('select')}>
        Вибір
      </Button>
      <Button icon="room" aria-pressed={tool === 'room'} onClick={() => activate('room')}>
        Кімната
      </Button>
    </div>
  );
}
function Workspace({ plan, scene }: { plan?: ReactNode; scene?: ReactNode }) {
  const mode = useTransientStore((s) => s.viewMode);
  const [ratio, setRatio] = useState(50);
  const resize = (n: number) => setRatio(Math.min(80, Math.max(20, n)));
  const split = mode === 'split';
  return (
    <main className="workspace">
      {mode !== '3d' && (
        <div className="view" style={{ flex: split ? ratio : 1 }}>
          <Boundary>{plan}</Boundary>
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
        <div className="view" style={{ flex: split ? 100 - ratio : 1 }}>
          <Boundary>{scene}</Boundary>
        </div>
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
}: {
  plan?: ReactNode;
  scene?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  total?: ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [failedToLoad, fail] = useState(false);
  const [conflict, warn] = useState(false);
  const message = useTransientStore((s) => s.message);
  useEffect(() => {
    let current = true;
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
      return db.ready;
    });
    void loading.then(
      () => {
        if (current) setReady(true);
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
    window.addEventListener('keydown', handleKey);
    return () => {
      current = false;
      db?.dispose();
      detach();
      window.removeEventListener('error', failed);
      window.removeEventListener('unhandledrejection', failed);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);
  if (failedToLoad)
    return (
      <div className="problem" role="alert">
        Не вдалося відкрити проєкт.<Button onClick={() => location.reload()}>Повторити</Button>
      </div>
    );
  if (!ready) return <div className="problem">Відкриваю проєкт…</div>;
  return (
    <div className="app">
      <Toolbar />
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
        <Workspace plan={plan} scene={scene} />
        <aside aria-label="Панелі проєкту">{right}</aside>
      </div>
      <StatusBar total={total} />
      <Toast message={message} close={dismiss} />
    </div>
  );
}
const Viewport3D = lazy(() => import('@/scene3d'));
export function App() {
  return (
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
          <Editor2D />
        </Suspense>
      }
      scene={
        <Suspense fallback={<div className="problem">Завантажую 3D…</div>}>
          <Viewport3D />
        </Suspense>
      }
    />
  );
}
