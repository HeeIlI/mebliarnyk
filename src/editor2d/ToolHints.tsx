import { useTransientStore } from '@/state';

export function ToolHints() {
  const tool = useTransientStore((s) => s.tool);
  const hint = {
    wall: 'Клік — вузол. Enter — завершити, Backspace — крок назад, Esc — скасувати. Довжина в см.',
    door: 'Клік по стіні — двері. F — петлі, Shift+F — напрямок відкривання.',
    window: 'Клік по стіні — вікно.',
    passage: 'Клік по стіні — проріз.',
    measure: 'Два кліки — відстань і кут. Esc — завершити.',
  } as Partial<Record<typeof tool, string>>;
  return hint[tool] ? <p className="plan-tool-hint">{hint[tool]}</p> : null;
}
