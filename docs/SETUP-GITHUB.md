# Налаштування GitHub і Codex (сесія 1, роль C)

Займає ~30–40 хвилин. Робить одна людина з правами адміністратора, решта перевіряє доступ.

## 1. Організація і репозиторій

1. Створіть організацію на GitHub (безкоштовний план) і запросіть трьох учасників.
2. Створіть порожній репозиторій `mebliarnyk` (без README, .gitignore і ліцензії — вони вже є в каркасі).
3. Розпакуйте архів каркаса і залийте його:

   ```sh
   cd mebliarnyk
   git init -b main
   git add -A
   git commit -m "chore: project scaffold"
   git remote add origin https://github.com/<org>/mebliarnyk.git
   git push -u origin main
   ```

4. Ліцензію оберіть у сесії 1 (наприклад MIT) і додайте файл `LICENSE` окремим PR.

## 2. GitHub Pages

Settings → Pages → Build and deployment → Source: **GitHub Actions**.
Після першого зеленого прогону CI на `main` сайт буде на `https://<org>.github.io/mebliarnyk/`.

## 3. Мітки, issues, захист main

Потрібен GitHub CLI (`gh auth login`). З кореня репозиторію:

```sh
node scripts/github/bootstrap.mjs all --dry-run   # подивитися, що буде зроблено
node scripts/github/bootstrap.mjs labels          # мітки + milestone "Build 1"
node scripts/github/bootstrap.mjs issues          # 32 issues білду 1 з docs/issues/build-1
node scripts/github/bootstrap.mjs protect         # захист main
```

`protect` запускайте **після** першого прогону CI: GitHub має вже знати назви перевірок
`typecheck · lint · test · build · size` і `e2e (Playwright)`.
Захист: зміни тільки через PR, 1 апрув, зелений CI, лінійна історія, без force push.

Скрипт `issues` записує `docs/issues/build-1/created.json` (id → номер issue) і замінює
посилання між задачами на `#номер`. Повторний запуск пропускає вже створені. `created.json` можна закомітити.

Далі: заповніть `.github/CODEOWNERS` реальними логінами і, якщо хочете, увімкніть
"Require review from Code Owners" у налаштуваннях захисту гілки.

## 4. Codex

1. Кожен учасник: у ChatGPT відкрийте Codex, підключіть GitHub-акаунт і дайте доступ до
   організації та репозиторію `mebliarnyk` (GitHub попросить встановити застосунок ChatGPT
   Codex Connector на організацію — це робить адміністратор один раз).
2. Для хмарних задач створіть середовище (environment) для репозиторію:
   - Setup script: `corepack enable && pnpm install --frozen-lockfile`
   - Node 22.
3. Для локальної роботи (CLI або розширення IDE) достатньо клонувати репо і виконати `pnpm install`.
4. Перевірка доступу: кожен запускає задачу «Read AGENTS.md and list the module owners. Do not change files.»
   Відповідь має перелічити модулі A–D з таблиці в `AGENTS.md`.

Codex автоматично читає `AGENTS.md` з кореня і з папки, де працює. Тому:

- задача для Codex = текст issue цілком (він уже за шаблоном: мета, дозволені файли, критерії, тести);
- нова сесія Codex на кожну задачу;
- reasoning — як вказано в issue (`effort:high` для геометрії, store, персистентності).

## 5. Перевірка, що все готово

- [ ] CI зелений на `main`, сайт відкривається на Pages
- [ ] `main` захищений, пряме `git push` в `main` відхиляється
- [ ] 32 issues у milestone "Build 1", з мітками ролей
- [ ] Кожен з чотирьох запустив задачу Codex на репо
