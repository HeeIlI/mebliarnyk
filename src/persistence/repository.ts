import Dexie from 'dexie';
import type { ProjectDocument } from '@/domain';

export interface ProjectRepository {
  load(id: string): Promise<unknown>;
  /** Save a snapshot and update lastProjectId atomically. */
  save(doc: ProjectDocument): Promise<void>;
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
  }
  images() {
    return this.db.table<{ id: string; projectId: string; blob: Blob }, string>('blobs');
  }
  async load(id: string) {
    const row = await this.db.table<Row, string>('projects').get(id);
    if (!row) return undefined;
    return Object.hasOwn(row, 'doc') ? row.doc : row;
  }
  async save(doc: ProjectDocument) {
    const { id, name, updatedAt, schemaVersion } = doc;
    await this.db.transaction('rw', ['projects', 'meta'], async () => {
      await this.db.table<Row, string>('projects').put({ id, name, updatedAt, schemaVersion, doc });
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
  save(doc: ProjectDocument) {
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
