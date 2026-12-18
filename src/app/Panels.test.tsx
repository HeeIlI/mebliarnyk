// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { it, expect, vi } from 'vitest';
import { createEmptyProject } from '@/domain';
import { getDocument, replaceDocument, undo, addRoom } from '@/state';
import { LeftPanels, RightPanels, BudgetTotal } from './Panels';
it('places furniture in the selected room and updates the inspector on undo', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  replaceDocument(createEmptyProject('A'));
  addRoom({ x: -6000, y: 0, widthMm: 2000, depthMm: 3000 });
  addRoom({ x: 100, y: 100, widthMm: 3600, depthMm: 4200 });
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <>
          <LeftPanels />
          <RightPanels />
          <BudgetTotal />
        </>,
      );
      await Promise.resolve();
    });
    const sofa = host.querySelector<HTMLButtonElement>('button[aria-label="Диван"]');
    expect(sofa).toBeTruthy();
    act(() => sofa?.click());
    await act(() => vi.dynamicImportSettled());
    expect(Object.values(getDocument().furniture)).toMatchObject([
      { position: { x: 1900, y: 2200 } },
    ]);
    expect(host.querySelector<HTMLInputElement>('[aria-label="Ширина, см"]')?.value).toBe('220');
    expect(host.textContent).toContain('Ціна невідома');
    act(() => {
      undo();
    });
    expect(host.querySelector('[aria-label="Ширина, см"]')).toBeNull();
    expect(host.textContent).toContain('Поки що порожньо');
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
