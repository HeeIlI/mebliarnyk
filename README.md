# Меблярник

_Mebliarnyk — make sure a sofa will fit._

Планувальник квартири в браузері: накреслити план у 2D → розставити меблі → побачити в 3D →
порахувати кошторис. Працює локально, без сервера; дані зберігаються в браузері (IndexedDB).

> Статус: білд 1 (vertical slice) у роботі. Поки що в `main` лише каркас.

## Запуск

Потрібні Node 22+ і pnpm (через corepack).

```sh
corepack enable
pnpm install
pnpm dev            # http://localhost:5173
```

| Команда       | Що робить                                        |
| ------------- | ------------------------------------------------ |
| `pnpm dev`    | dev-сервер                                       |
| `pnpm check`  | typecheck + lint + format + unit-тести (як у CI) |
| `pnpm test`   | unit-тести (Vitest)                              |
| `pnpm bench`  | бенчмарки (`*.bench.ts`)                         |
| `pnpm build`  | продакшн-збірка в `dist/`                        |
| `pnpm size`   | бюджет розміру JS (після `build`)                |
| `pnpm e2e`    | Playwright e2e (сам збирає і запускає preview)   |
| `pnpm format` | Prettier по всьому репо                          |

Перед першим `pnpm e2e` локально: `pnpm exec playwright install chromium`.

## Структура

```text
src/
  app/          C  композиція: shell, layout, гарячі клавіші, lazy 3D
  ui/           C  компоненти й дизайн-токени
  domain/       A  Zod-схеми документа, одиниці — спільний контракт
  geometry/     A  чиста геометрія: стіни, площі, snapping, колізії
  editor2d/     A  2D-редактор на Konva
  scene3d/      B  3D-сцена на React Three Fiber (окремий lazy-чанк)
  state/        D  store, команди, undo/redo, transient state
  persistence/  D  Dexie, автозбереження, міграції
  io/           D  імпорт/експорт JSON
  catalog/      D  каталог товарів, fit-фільтр
  budget/       D  кошторис
e2e/            Playwright-сценарії
fixtures/       тестові документи
docs/adr/       архітектурні рішення (ADR)
docs/issues/    задачі білдів як промпти для Codex
scripts/        службові скрипти (GitHub, каталог)
```

Межі модулів (хто кого може імпортувати) перевіряє ESLint — див. `eslint.config.js` і `AGENTS.md`.

## Як ми працюємо

- Правила для Codex і для людей — у [`AGENTS.md`](AGENTS.md). Codex читає його в кожній задачі.
- 1 issue = 1 PR, до ~200 рядків diff, один рев'юер, зелений CI. `main` захищений.
- Гілки: `<роль>/<номер>-<коротко>`, наприклад `a/12-room-geometry`.
- Одиниці документа — цілі міліметри, гроші — копійки. Деталі в
  [ADR-001](docs/adr/ADR-001-coordinates-and-units.md).
- Нові залежності — тільки через ADR.

## CI і деплой

GitHub Actions (`.github/workflows/ci.yml`): typecheck, lint, format, unit-тести, build, size-limit
і Playwright e2e на кожен PR. Після злиття в `main` — деплой на GitHub Pages.

Налаштування репозиторію з нуля: [`docs/SETUP-GITHUB.md`](docs/SETUP-GITHUB.md).

## Бюджет продуктивності

| Метрика                   | Ціль                   | Перевірка          |
| ------------------------- | ---------------------- | ------------------ |
| Стартовий JS без 3D       | ≤ 250 КБ gzip          | size-limit у CI    |
| 3D-чанк                   | ≤ 300 КБ gzip, lazy    | size-limit у CI    |
| Drag меблів у 2D          | 60 FPS на 200 об'єктах | Chrome Performance |
| Колізії після переміщення | ≤ 4 мс на 200 об'єктах | `pnpm bench`       |
| Undo/redo                 | ≤ 16 мс                | unit-тест          |
