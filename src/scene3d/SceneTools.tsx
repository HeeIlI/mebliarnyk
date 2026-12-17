import { Suspense, useState, useRef, useEffect } from 'react';
import { useTransientStore } from '@/state';
import type { useSceneControls } from './useSceneControls';

import { RenderDialog } from './lazyDialog';

function download(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Меблярник-' + new Date().toISOString().replace(/[:.]/g, '-') + '.png';
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

function Options<T extends string | boolean>({
  label,
  value,
  change,
  items,
}: {
  label: string;
  value: T;
  change: (next: T) => void;
  items: [T, string][];
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div>
        {items.map(([key, name]) => (
          <button key={name} type="button" aria-pressed={key === value} onClick={() => change(key)}>
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SceneTools({ controls: c }: { controls: ReturnType<typeof useSceneControls> }) {
  const [open, setOpen] = useState(false);
  const [render, setRender] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const level = useTransientStore((s) => s.levelDisplay);
  const changeLevel = useTransientStore((s) => s.setLevelDisplay);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !panel.current?.contains(e.target) &&
        !trigger.current?.contains(e.target)
      )
        setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);
  return (
    <>
      <button type="button" ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)}>
        Вигляд 3D
      </button>
      {open && (
        <div className="scene-options" ref={panel}>
          <Options
            label="Стіни"
            value={c.wallDisplay}
            change={c.setWallDisplay}
            items={[
              ['3d-full', 'Повні'],
              ['cutaway', 'У розрізі'],
              ['low', 'Низькі'],
            ]}
          />
          <Options
            label="Поверхи"
            value={level}
            change={changeLevel}
            items={[
              ['active', 'Активний'],
              ['ghost-below', 'З нижнім'],
              ['all', 'Усі'],
            ]}
          />
          <Options
            label="Двері"
            value={c.doorsOpen}
            change={c.setDoorsOpen}
            items={[
              [false, 'Зачинені'],
              [true, 'Відчинені'],
            ]}
          />
          <Options
            label="Освітлення"
            value={c.lightPreset}
            change={c.setLightPreset}
            items={[
              ['day', 'День'],
              ['evening', 'Вечір'],
            ]}
          />
          <Options
            label="Якість перегляду"
            value={c.renderQuality}
            change={c.setRenderQuality}
            items={[
              ['draft', 'Швидка'],
              ['high', 'Висока'],
            ]}
          />
        </div>
      )}
      <button
        type="button"
        className="primary"
        aria-label="Рендер"
        onClick={() => {
          setOpen(false);
          setRender(true);
        }}
      >
        Рендер
      </button>
      {render && (
        <Suspense fallback={<span role="status">…</span>}>
          <RenderDialog onClose={() => setRender(false)} onSave={download} />
        </Suspense>
      )}
    </>
  );
}
