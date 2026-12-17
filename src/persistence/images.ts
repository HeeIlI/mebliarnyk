import { DexieProjectRepository } from './repository';
import { newId } from '@/domain';

export async function savePlanImage(projectId: string, blob: Blob) {
  const repo = new DexieProjectRepository();
  try {
    const id = newId();
    await repo.images().put({ id, projectId, blob });
    return id;
  } finally {
    repo.close();
  }
}
export async function getBlobUrl(id: string) {
  const repo = new DexieProjectRepository();
  try {
    const row = await repo.images().get(id);
    return row ? URL.createObjectURL(row.blob) : undefined;
  } finally {
    repo.close();
  }
}
