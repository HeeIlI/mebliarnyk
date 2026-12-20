import { expect, test } from '@playwright/test';
import legacy from '../fixtures/v0/demo-room.json' with { type: 'json' };

test('upgrades a Build 1 database with the last v0 document and its images', async ({ page }) => {
  await page.goto('/favicon.svg');
  await page.evaluate(
    (doc) =>
      new Promise<void>((resolve, reject) => {
        const db = indexedDB.open('mebliarnyk', 10);
        db.onupgradeneeded = () => {
          const create = (name: string, keyPath = 'id') =>
            db.result.createObjectStore(name, {
              keyPath,
              autoIncrement: name === 'projects_corrupt',
            });
          const projects = create('projects');
          for (const key of ['name', 'updatedAt', 'schemaVersion']) projects.createIndex(key, key);
          projects.put({
            id: doc.id,
            name: doc.name,
            updatedAt: doc.updatedAt,
            schemaVersion: 0,
            doc,
          });
          const blobs = create('blobs');
          blobs.createIndex('projectId', 'projectId');
          blobs.put({ id: 'image', projectId: doc.id, blob: new Blob(['image']) });
          const corrupt = create('projects_corrupt');
          for (const key of ['projectId', 'savedAt']) corrupt.createIndex(key, key);
          create('meta', 'key').put({ key: 'lastProjectId', value: doc.id });
        };
        db.onsuccess = () => {
          db.result.close();
          resolve();
        };
        db.onerror = () => reject(new Error('Database operation failed'));
      }),
    legacy,
  );
  await page.goto('/');
  await expect(page.getByLabel('Назва проєкту')).toHaveValue(legacy.name);
  const data = await page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const db = indexedDB.open('mebliarnyk');
        db.onerror = () => reject(new Error('Database operation failed'));
        db.onsuccess = () => {
          const tx = db.result.transaction(['projects', 'blobs', 'session']);
          const project = tx.objectStore('projects').get('demo');
          const images = tx.objectStore('blobs').count();
          const session = tx.objectStore('session').get('lastProjectId');
          tx.oncomplete = () => {
            resolve([
              (project.result as { doc: { schemaVersion: number } }).doc.schemaVersion,
              images.result,
              (session.result as { tabs: string[] }).tabs,
            ]);
            db.result.close();
          };
        };
      }),
  );
  expect(data).toEqual([1, 1, ['demo']]);
});
