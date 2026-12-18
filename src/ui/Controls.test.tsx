// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { it, expect, vi, afterEach } from 'vitest';
import {
  Button,
  IconButton,
  Segmented,
  Tabs,
  Section,
  Select,
  Slider,
  Swatch,
  Menu,
  ContextMenu,
  Popover,
  Tooltip,
  Dialog,
  Toast,
} from './index';
import { measure } from './measure';

function render(children: ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const el = document.createElement('div');
  document.body.append(el);
  const root = createRoot(el);
  act(() => root.render(children));
  clean = () => {
    act(() => root.unmount());
    el.remove();
  };
  return (selector: string) => {
    const target = el.querySelector<HTMLElement>(selector);
    if (!target) throw Error('Missing ' + selector);
    return target;
  };
}
let clean = () => {};
afterEach(() => {
  clean();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function press(el: HTMLElement, key: string, shiftKey = false) {
  act(() => {
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
    );
  });
}
const choices = ['Стіна', 'Стеля', 'Підлога'];
it('parses signed lengths, arithmetic and units without evaluating code', () => {
  expect(measure('120+15', 'см')).toBe(135);
  expect(measure('3,6 м', 'см')).toBe(360);
  expect(measure('2400 мм - 20 см', 'см')).toBe(220);
  expect(measure('2+3*5', 'см')).toBe(17);
  expect(measure('10 см', 'мм')).toBe(100);
  expect(measure('10 см', 'м')).toBe(0.1);
  expect(measure('-15,5°', '°')).toBe(-15.5);
  for (const raw of ['1/0', '2**2', '0,', '5+', '30°', 'x', 'alert(1)', '2 3', ''])
    expect(measure(raw, 'см')).toBeUndefined();
  expect(measure('10 см', '°')).toBeUndefined();
});
it('activates buttons and exposes labels, values and disclosure', () => {
  const run = vi.fn();
  const get = render(
    <>
      <Button disabled onClick={run}>
        Ні
      </Button>
      <IconButton label="Так" icon="check" onClick={run} />
      <Section title="Деталі">
        <Select label="Колір" onChange={run}>
          <option>Синій</option>
          <option>Білий</option>
        </Select>
        <Slider label="Розмір" defaultValue={42} />
        <Swatch label="М’ята" color="#4e9" onClick={run} aria-pressed />
      </Section>
    </>,
  );
  act(() => {
    get('button').click();
    get('[aria-label=Так]').click();
    get('[aria-pressed]').click();
  });
  expect(run).toHaveBeenCalledTimes(2);
  expect(get('input[type=range]')).toHaveProperty('value', '42');
  const select = get('select') as HTMLSelectElement;
  act(() => {
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(run).toHaveBeenCalledTimes(3);
  const details = get('details') as HTMLDetailsElement;
  expect(details.open).toBe(true);
  act(() => get('summary').click());
  expect(details.open).toBe(false);
});
it('navigates tabs and segmented buttons without global hotkeys', () => {
  const onChange = vi.fn();
  const props = { label: 'Тип', options: choices, value: 0, onChange };
  const get = render(
    <>
      <Tabs {...props} panels={choices} />
      <Segmented {...props} />
    </>,
  );
  const tab = get('[role=tab]');
  expect(get('[role=tabpanel]').textContent).toBe(choices[0]);
  press(tab, 'ArrowLeft');
  expect(onChange).toHaveBeenCalledWith(2);
  expect(document.activeElement?.textContent).toBe(choices[2]);
  press(get('[aria-pressed]'), 'ArrowRight');
  expect(onChange).toHaveBeenLastCalledWith(1);
});
it('opens a menu, selects an action and dismisses a context menu', () => {
  const run = vi.fn();
  const items = choices.map((label) => ({ label, run }));
  const get = render(
    <>
      <Menu label="Дії" items={items} />
      <ContextMenu label="План" items={items}>
        Вибір
      </ContextMenu>
    </>,
  );
  const trigger = get('button');
  act(() => trigger.click());
  expect(document.activeElement).toBe(get('[role=menuitem]'));
  press(get('[role=menuitem]'), 'End');
  expect(document.activeElement?.textContent).toBe(choices[2]);
  act(() => get('[role=menuitem]:last-child').click());
  expect(run).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(trigger);
  const plan = get('[aria-label=План]');
  press(plan, 'F10', true);
  press(get('[role=menuitem]'), 'Escape');
  expect(document.activeElement).toBe(plan);
  act(() => {
    plan.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
  });
  expect(get('[role=menu]')).toBeTruthy();
});
it('shows keyboard hints, dismisses popovers, restores dialog focus and closes toast', () => {
  const close = vi.fn();
  const get = render(
    <>
      <Tooltip label="Видалити" shortcut="Del">
        <Button>Дія</Button>
      </Tooltip>
      <Popover label="Фільтр">Текст</Popover>
      <Toast close={close} message="Збережено" />
    </>,
  );
  act(() => get('button').focus());
  expect(get('[role=tooltip]').textContent).toContain('Del');
  press(get('button'), 'Escape');
  expect(document.querySelector('[role=tooltip]')).toBeNull();
  const trigger = get('[aria-expanded]');
  act(() => trigger.click());
  press(get('[role=dialog]'), 'Escape');
  expect(document.activeElement).toBe(trigger);
  act(() => get('.toast button').click());
  expect(close).toHaveBeenCalledOnce();
});
it('handles native dialog cancellation and restores prior focus', () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const close = vi.fn();
  const previous = document.createElement('button');
  document.body.append(previous);
  previous.focus();
  const get = render(
    <Dialog title="Файл" close={close}>
      Зберегти?
    </Dialog>,
  );
  act(() => {
    get('dialog').dispatchEvent(new Event('cancel'));
  });
  expect(close).toHaveBeenCalledOnce();
  clean();
  clean = () => {};
  expect(document.activeElement).toBe(previous);
  previous.remove();
});
