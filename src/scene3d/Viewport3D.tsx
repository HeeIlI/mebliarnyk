import {
  Component,
  useCallback,
  useInsertionEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createRoot } from '@react-three/fiber';
import { canCreateWebGLContext } from './model/resources';
import type { Preset } from './model/camera';
import { Scene } from './Scene';
import './scene.css';

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onFailure();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

// Register only our meshes through R3F's createRoot. The stock Canvas extends all of three,
// including loaders and materials this editor does not use.
function Canvas({ children, onFailure }: { children: ReactNode; onFailure: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<ReturnType<typeof createRoot> | null>(null);
  // Avoid disposing a live root during StrictMode effect replay.
  useInsertionEffect(
    () => () => {
      root.current?.unmount();
      root.current = null;
    },
    [],
  );
  useLayoutEffect(() => {
    const el = canvas.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    let live = true;
    const resize = () => {
      const { width, height, top, left } = host.getBoundingClientRect();
      if (!width || !height) return;
      const renderer = (root.current ??= createRoot(el));
      void renderer
        .configure({
          size: { width, height, top, left },
          frameloop: 'demand',
          dpr: [1, 2],
          camera: { fov: 45 },
          flat: true,
        })
        .then(() => {
          if (live)
            renderer.render(<SceneBoundary onFailure={onFailure}>{children}</SceneBoundary>);
        })
        .catch(() => {
          if (live) onFailure();
        });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    el.addEventListener('webglcontextlost', onFailure);
    resize();
    return () => {
      live = false;
      observer.disconnect();
      el.removeEventListener('webglcontextlost', onFailure);
    };
  }, [children, onFailure]);
  return <canvas ref={canvas} aria-label="Тривимірний вигляд плану" />;
}

export function Viewport3D() {
  const [active, setActive] = useState(() => canCreateWebGLContext());
  const [view, setView] = useState<{ preset: Preset; revision: number }>({
    preset: 'perspective',
    revision: 0,
  });
  const change = (preset: Preset) => setView((old) => ({ preset, revision: old.revision + 1 }));
  const fail = useCallback(() => setActive(false), []);
  return (
    <div data-testid="scene3d" className="scene-view">
      {active ? (
        <>
          <Canvas onFailure={fail}>
            <Scene view={view} />
          </Canvas>
          <div className="scene-presets">
            <button
              type="button"
              aria-pressed={view.preset === 'top'}
              onClick={() => change('top')}
            >
              Згори
            </button>
            <button
              type="button"
              aria-pressed={view.preset === 'perspective'}
              onClick={() => change('perspective')}
            >
              Перспектива
            </button>
          </div>
        </>
      ) : (
        <div className="scene-error">
          <p>3D недоступне на цьому пристрої</p>
          <button type="button" onClick={() => setActive(canCreateWebGLContext())}>
            Спробувати ще раз
          </button>
        </div>
      )}
    </div>
  );
}
