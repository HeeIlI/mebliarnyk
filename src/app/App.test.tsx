// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell } from './App';
it('renders the editor shell with storage disabled', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const element = document.createElement('div');
  const root = createRoot(element);
  try {
    await act(async () => {
      root.render(<Shell />);
      await Promise.resolve();
    });
    await act(() => vi.dynamicImportSettled());
    expect(element.querySelector('h1')?.textContent).toBe('меблярник.');
    expect(element.querySelector('[role=toolbar]')).toBeTruthy();
    expect(element.querySelector('[role=status]')?.textContent).toContain('експорт');
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
