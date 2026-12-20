import { getDocument, useTransientStore } from '@/state';
import { exportProject, serializeProject, importProject as read } from '@/io';
import { collectAssets, restoreAssets } from '@/persistence';
import { desktopExport } from './desktop';
export const importProject = (file: File) => read(file, restoreAssets);
export async function backup() {
  try {
    const doc = getDocument();
    const assets = await collectAssets(doc);
    const result = desktopExport(serializeProject(doc, assets));
    if (result) return await result;
    exportProject(doc, assets);
    return true;
  } catch {
    useTransientStore
      .getState()
      .notify('Не вдалося експортувати проєкт. Перевірте підкладки та ліміт 50 МіБ.');
    return false;
  }
}
