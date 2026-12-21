export type RecoveryEntry = { id: string; name: string; source: string; updatedAt: number };
const prefix = 'gp5-recovery:';

// One entry per tab/document: tabs never overwrite each other's unsaved work.
export class RecoveryStore {
  constructor(private storage: Storage) {}
  write(entry: RecoveryEntry) {
    const previous = this.read(entry.id);
    if (previous && previous.updatedAt > entry.updatedAt) return;
    this.storage.setItem(prefix + entry.id, JSON.stringify(entry));
  }
  read(id: string): RecoveryEntry | null {
    try {
      const e = JSON.parse(this.storage.getItem(prefix + id) || 'null');
      return e && e.id === id && typeof e.name === 'string' && typeof e.source === 'string' && Number.isFinite(e.updatedAt) ? e : null;
    } catch { return null; }
  }
  list(): RecoveryEntry[] {
    const entries: RecoveryEntry[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(prefix)) { const e = this.read(key.slice(prefix.length)); if (e) entries.push(e); }
    }
    return entries.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  remove(id: string) { this.storage.removeItem(prefix + id); }
}
