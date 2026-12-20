import { useState } from 'react';
import { commandMessages, renameProject, useDocumentStore, useTransientStore } from '@/state';
import { Button, Field } from '@/ui';
import { LevelDialog } from '../LevelControls';

export function ProjectInspector() {
  const name = useDocumentStore((s) => s.doc.name);
  const levelId = useTransientStore((s) => s.activeLevelId);
  const level = useDocumentStore((s) => (levelId ? s.doc.levels[levelId] : undefined));
  const canDelete = useDocumentStore((s) => Object.keys(s.doc.levels).length > 1);
  const [editing, edit] = useState(false);
  return (
    <>
      <Field
        label="Назва документа"
        key={name}
        value={name}
        commit={(value) => {
          const result = renameProject(value);
          return result.ok ? undefined : commandMessages[result.reason];
        }}
      />
      {level && (
        <>
          <div className="pair">
            <strong>{level.name}</strong>
            <Button icon="edit" onClick={() => edit(true)}>
              Змінити поверх
            </Button>
          </div>
          <div className="pair">
            Висота<strong>{level.heightMm.toLocaleString('uk-UA')} мм</strong>
          </div>
          <div className="pair">
            Рівень підлоги<strong>{level.elevationMm.toLocaleString('uk-UA')} мм</strong>
          </div>
          <div className="pair">
            Перекриття<strong>{level.slabMm.toLocaleString('uk-UA')} мм</strong>
          </div>
          {editing && (
            <LevelDialog
              key={level.id}
              level={level}
              source={level.id}
              canDelete={canDelete}
              close={() => edit(false)}
            />
          )}
        </>
      )}
      <p className="hint">Виберіть об’єкт на плані або у списку, щоб змінити його властивості.</p>
    </>
  );
}
