import { useState } from 'react';
import { preferences, useTransientStore } from '@/state';
import { Button, Dialog, Select } from '@/ui';
import './settings.css';

export function Settings({ close }: { close: () => void }) {
  const current = preferences.getState();
  const [error, setError] = useState('');
  const theme = getComputedStyle(document.documentElement).colorScheme;
  const dark =
    theme === 'dark' ||
    (theme === 'light dark' && matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <Dialog title="Налаштування" close={close}>
      <form
        className="settings"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const units = data.get('units');
          const saved = preferences.update({
            theme: data.get('theme') === 'dark' ? 'dark' : 'light',
            units: units === 'm' || units === 'mm' ? units : 'cm',
            inspectorWidth: Number(data.get('width')),
          });
          if (!saved) return setError('Вкажіть ширину від 240 до 420 пкс.');
          try {
            if (
              localStorage.getItem('mebliarnyk.prefs.v1') !== JSON.stringify(preferences.getState())
            ) {
              throw Error();
            }
          } catch {
            useTransientStore
              .getState()
              .notify('Сховище недоступне. Налаштування діятимуть лише до перезапуску.');
          }
          close();
        }}
      >
        <label>
          Тема
          <Select label="Тема" name="theme" defaultValue={dark ? 'dark' : 'light'}>
            <option value="light">Світла</option>
            <option value="dark">Темна</option>
          </Select>
        </label>
        <label>
          Одиниці розмірів
          <Select label="Одиниці розмірів" name="units" defaultValue={current.units}>
            <option value="mm">Міліметри</option>
            <option value="cm">Сантиметри</option>
            <option value="m">Метри</option>
          </Select>
        </label>
        <label>
          Ширина інспектора, пкс
          <input
            type="number"
            name="width"
            min={240}
            max={420}
            required
            defaultValue={current.inspectorWidth}
          />
        </label>
        {error && <span role="alert">{error}</span>}
        <footer>
          <Button onClick={close}>Скасувати</Button>
          <Button className="primary" type="submit">
            Зберегти
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}
