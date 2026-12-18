import { getDocument } from '@/state';
import { exportProject, serializeProject } from '@/io';
import { desktopExport } from './desktop';
export { importProject } from '@/io';
export async function backup() {
  const doc = getDocument();
  const result = desktopExport(serializeProject(doc));
  if (result) return result;
  exportProject(doc);
  return true;
}
