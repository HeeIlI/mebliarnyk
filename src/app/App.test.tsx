// @vitest-environment jsdom
import { it, expect, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useTransientStore } from '@/state';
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

it('shares editor modes between the mode buttons and keyboard shortcuts', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const element = document.createElement('div');
  document.body.append(element);
  const root = createRoot(element);
  const initial = useTransientStore.getState();
  const button = (label: string) =>
    Array.from(element.querySelectorAll('button')).find(
      (node) => node.textContent?.trim() === label,
    );
  const press = (code: string, target: EventTarget = window) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
    });
  try {
    await act(async () => {
      root.render(<Shell />);
      await vi.dynamicImportSettled();
    });
    await act(() => vi.dynamicImportSettled());
    expect(button('Будівництво')?.getAttribute('aria-pressed')).toBe('true');
    act(() => button('Кімната')?.click());
    expect(useTransientStore.getState().tool).toBe('room');
    act(() => button('Облаштування')?.click());
    expect(useTransientStore.getState()).toMatchObject({ mode: 'furnish', tool: 'select' });
    expect(button('Кімната')).toBeUndefined();
    press('Digit3');
    expect(button('Стеля')?.getAttribute('aria-pressed')).toBe('true');
    const title = element.querySelector('input');
    expect(title).toBeTruthy();
    if (title) press('Digit1', title);
    expect(button('Стеля')?.getAttribute('aria-pressed')).toBe('true');
    press('Digit1');
    act(() => button('Кімната')?.click());
    press('KeyV');
    expect(button('Вибір')?.getAttribute('aria-pressed')).toBe('true');
    act(() => button('Кімната')?.click());
    press('Escape');
    expect(button('Вибір')?.getAttribute('aria-pressed')).toBe('true');
    press('Digit2');
    expect(button('Облаштування')?.getAttribute('aria-pressed')).toBe('true');
  } finally {
    act(() => root.unmount());
    element.remove();
    useTransientStore.setState(initial);
    vi.unstubAllGlobals();
  }
});
