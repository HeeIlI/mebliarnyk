import { useState, type FormEvent } from 'react';
import type { Level } from '@/domain';
import {
  addLevel,
  commandMessages,
  deleteLevel,
  updateLevel,
  useDocumentStore,
  useTransientStore,
  type CommandResult,
} from '@/state';
import { Button, Dialog, IconButton } from '@/ui';

type Copy = NonNullable<Parameters<typeof addLevel>[0]['copy']>;

export function LevelDialog({
  level,
  source,
  close,
  canDelete,
}: {
  level?: Level;
  source: string | null;
  close: () => void;
  canDelete: boolean;
}) {
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  function finish(result: CommandResult) {
    if (!result.ok) {
      setError(commandMessages[result.reason]);
      return;
    }
    if (!level) useTransientStore.getState().setActiveLevelId(result.id);
    close();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (level) {
      const name = data.get('name');
      if (typeof name !== 'string') return;
      finish(
        updateLevel(level.id, {
          name: name.trim(),
          elevationMm: Number(data.get('elevation')),
          heightMm: Number(data.get('height')),
          slabMm: Number(data.get('slab')),
        }),
      );
    } else {
      finish(addLevel({ copy: data.get('copy') as Copy, copyFrom: source ?? undefined }));
    }
  }
  return (
    <Dialog title={level ? 'Налаштування поверху' : 'Новий поверх'} close={close}>
      {removing && level ? (
        <>
          <p>Видалити «{level.name}» разом зі стінами, меблями та іншими об’єктами?</p>
          <Button onClick={() => finish(deleteLevel(level.id))}>
            Видалити поверх і його вміст
          </Button>
          <Button onClick={() => setRemoving(false)}>Назад</Button>
        </>
      ) : (
        <form className="editor-form" onSubmit={submit}>
          {level ? (
            <>
              <label>
                Назва поверху
                <input name="name" defaultValue={level.name} required />
              </label>
              <label>
                Рівень підлоги, мм
                <input name="elevation" type="number" defaultValue={level.elevationMm} required />
              </label>
              <label>
                Висота поверху, мм
                <input name="height" type="number" defaultValue={level.heightMm} required />
              </label>
              <label>
                Товщина перекриття, мм
                <input name="slab" type="number" defaultValue={level.slabMm} required />
              </label>
              {canDelete && <Button onClick={() => setRemoving(true)}>Видалити поверх</Button>}
            </>
          ) : (
            <label>
              Копіювати на новий поверх
              <select name="copy">
                <option value="none">Порожній поверх</option>
                <option value="outline">Зовнішній контур</option>
                <option value="walls">Усі стіни</option>
              </select>
            </label>
          )}
          <Button className="primary" type="submit">
            {level ? 'Зберегти' : 'Створити поверх'}
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}

export function LevelControls() {
  const levels = useDocumentStore((s) => s.doc.levels);
  const active = useTransientStore((s) => s.activeLevelId);
  const display = useTransientStore((s) => s.levelDisplay);
  const [dialog, setDialog] = useState<'add' | 'edit'>();
  const level = active ? levels[active] : undefined;
  const options = Object.values(levels).sort((a, b) => a.order - b.order);
  if (!level) return null;
  return (
    <div className="level-controls" role="group" aria-label="Поверхи">
      <select
        aria-label="Активний поверх"
        value={level.id}
        onChange={(event) => useTransientStore.getState().setActiveLevelId(event.target.value)}
        onContextMenu={(event) => {
          event.preventDefault();
          setDialog('edit');
        }}
      >
        {options.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <IconButton icon="plus" label="Додати поверх" onClick={() => setDialog('add')} />
      <Button
        title="Налаштування поверху"
        aria-label="Налаштування поверху"
        onClick={() => setDialog('edit')}
      >
        ⋯
      </Button>
      <select
        aria-label="Відображення поверхів"
        value={display}
        onChange={(event) =>
          useTransientStore.getState().setLevelDisplay(event.target.value as typeof display)
        }
      >
        <option value="active">Активний</option>
        <option value="ghost-below">З нижнім</option>
        <option value="all">Усі поверхи</option>
      </select>
      {dialog && (
        <LevelDialog
          level={dialog === 'edit' ? level : undefined}
          source={active}
          canDelete={options.length > 1}
          close={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}
