import * as z from 'zod';
import { SUPPORTED_SCHEMA_VERSION, type ProjectDocument } from '@/domain';
import { explain, failure, migrate, NEWER, type ImportResult } from './migrate';
export { migrate, type ImportResult };

const envelope = z.strictObject({
  format: z.literal('mebliarnyk'),
  schemaVersion: z.number().int().nonnegative(),
  exportedAt: z.iso.datetime(),
  document: z.unknown(),
});
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const safeName = (name: string) =>
  name
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\p{Cc}/gu, '-')
    .slice(0, 80) || 'project';
export function serializeProject(document: ProjectDocument) {
  const exportedAt = new Date().toISOString();
  const name = safeName(document.name) + '-' + exportedAt.slice(0, 10) + '.mebliarnyk.json';
  const text = JSON.stringify({
    format: 'mebliarnyk',
    schemaVersion: document.schemaVersion,
    exportedAt,
    document,
  });
  return { name, text };
}
export function exportProject(doc: ProjectDocument) {
  const { name, text } = serializeProject(doc);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  try {
    const anchor = document.createElement('a');
    anchor.download = name;
    anchor.href = url;
    anchor.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function importProject(file: File): Promise<ImportResult> {
  if (file.size > MAX_IMPORT_BYTES) return failure('Розмір файлу перевищує 10 МБ');
  let text: string;
  try {
    text = await file.text();
  } catch {
    return failure('Не вдалося прочитати файл');
  }
  if (!text.trim()) return failure('Файл порожній');
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return failure('Неправильний формат JSON');
  }
  const result = envelope.safeParse(raw);
  if (!result.success) return failure(explain(result.error.issues[0]));
  const { schemaVersion, document } = result.data;
  if (schemaVersion > SUPPORTED_SCHEMA_VERSION) return failure(NEWER);
  const parsed = migrate(document);
  if (
    parsed.ok &&
    document &&
    typeof document === 'object' &&
    'schemaVersion' in document &&
    document.schemaVersion !== schemaVersion
  )
    return failure('document.schemaVersion: версія документа не збігається з версією файлу');
  return parsed;
}
