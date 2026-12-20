import Dexie from 'dexie';
import { EntityId, type ProjectDocument } from '@/domain';
import { migrate } from '@/io';
import { z } from 'zod';

const order = z.array(EntityId).min(1).max(12);
type Session = { key: string; tabs: string[]; activeTabId: string };
function metadata({ id, name, variantName, familyId, updatedAt }: ProjectDocument) {
  return { id, name, variantName, familyId, updatedAt };
}
type Summary = ReturnType<typeof metadata>;

export interface ProjectRepository {
  load(id: string): Promise<unknown>;
  /** Save a snapshot and update lastProjectId atomically. */
  save(doc: ProjectDocument, tabs?: string[]): Promise<void>;
  session(): Promise<string[]>;
  list(): Promise<Summary[]>;
  remove(id: string): Promise<boolean>;
  getLastProjectId(): Promise<string | undefined>;
  setLastProjectId(id: string): Promise<void>;
  quarantine(raw: unknown, error: string, projectId?: string): Promise<void>;
  close?(): void;
}
type Row = { id: string; name: string; updatedAt: string; schemaVersion: number; doc: unknown };
type Corrupt = { raw: unknown; error: string; projectId?: string; savedAt: string };
const key = 'lastProjectId';

export class DexieProjectRepository implements ProjectRepository {
  private db = new Dexie('mebliarnyk');
  constructor() {
    this.db.version(1).stores({
      projects: 'id, name, updatedAt, schemaVersion',
      projects_corrupt: '++id, projectId, savedAt',
      blobs: 'id, projectId',
      meta: 'key',
    });
    this.db
      .version(2)
      .stores({
        projects: 'id, familyId, name, updatedAt, schemaVersion',
        session: 'key',
        thumbnails: 'projectId',
      })
      .upgrade(async (tx) => {
        await tx
          .table<Row>('projects')
          .toCollection()
          .modify((row) => {
            const parsed = migrate(row.doc ?? row);
            if (parsed.ok && parsed.value.id === row.id) {
              const doc = parsed.value;
              Object.assign(row, metadata(doc), { doc, schemaVersion: doc.schemaVersion });
            }
          });
        const last = await tx.table<{ value: string }>('meta').get(key);
        if (last)
          await tx.table('session').put({ key, tabs: [last.value], activeTabId: last.value });
      });
  }
  async session() {
    const row = await this.db.table<Session>('session').get(key);
    const result = order.safeParse(row?.tabs);
    return result.success ? [...new Set(result.data)] : [];
  }
  async list() {
    const rows = await this.db.table<Row>('projects').orderBy('updatedAt').reverse().toArray();
    return rows.flatMap(({ id, doc }) => {
      const result = migrate(doc);
      return result.ok && result.value.id === id ? [metadata(result.value)] : [];
    });
  }
  async remove(id: string) {
    return this.db.transaction('rw', ['projects', 'session', 'thumbnails', 'meta'], async () => {
      if ((await this.session()).includes(id) || (await this.getLastProjectId()) === id)
        return false;
      await this.db.table('projects').delete(id);
      await this.db.table('thumbnails').delete(id);
      return true;
    });
  }
  images() {
    return this.db.table<{ id: string; projectId: string; blob: Blob }, string>('blobs');
  }
  async load(id: string) {
    const row = await this.db.table<Row, string>('projects').get(id);
    if (!row) return undefined;
    return Object.hasOwn(row, 'doc') ? row.doc : row;
  }
  async save(doc: ProjectDocument, tabs?: string[]) {
    const { id, schemaVersion } = doc;
    await this.db.transaction('rw', ['projects', 'meta', 'session'], async () => {
      await this.db.table<Row, string>('projects').put({ ...metadata(doc), schemaVersion, doc });
      if (tabs) await this.db.table('session').put({ key, tabs, activeTabId: id });
      await this.setLastProjectId(id);
    });
  }
  async getLastProjectId() {
    const row = await this.db.table<{ key: string; value: string }, string>('meta').get(key);
    return row?.value;
  }
  async setLastProjectId(value: string) {
    await this.db.table('meta').put({ key, value });
  }
  async quarantine(raw: unknown, error: string, projectId?: string) {
    await this.db
      .table<Corrupt, number>('projects_corrupt')
      .add({ raw, error, projectId, savedAt: new Date().toISOString() });
  }
  close() {
    this.db.close();
  }
}

export class MemoryProjectRepository implements ProjectRepository {
  private projects = new Map<string, ProjectDocument>();
  private lastId?: string;
  private corrupt: Corrupt[] = [];
  load(id: string) {
    return Promise.resolve(this.projects.get(id) as unknown);
  }
  private ids: string[] = [];
  session() {
    return Promise.resolve([...this.ids]);
  }
  list() {
    return Promise.resolve([...this.projects.values()].map(metadata));
  }
  remove(id: string) {
    return Promise.resolve(
      !this.ids.includes(id) && id !== this.lastId && this.projects.delete(id),
    );
  }
  save(doc: ProjectDocument, tabs?: string[]) {
    if (tabs) this.ids = [...tabs];
    this.projects.set(doc.id, doc);
    return this.setLastProjectId(doc.id);
  }
  getLastProjectId() {
    return Promise.resolve(this.lastId);
  }
  setLastProjectId(id: string) {
    this.lastId = id;
    return Promise.resolve();
  }
  quarantine(raw: unknown, error: string, projectId?: string) {
    this.corrupt.push({ raw, error, projectId, savedAt: new Date().toISOString() });
    return Promise.resolve();
  }
}
