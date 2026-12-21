import { beforeEach, expect, it } from 'vitest';
import { RecoveryStore } from './recovery';
import { MemoryStorage } from '../tests/storage';
const storage = new MemoryStorage();
beforeEach(() => storage.clear());
it('isolates work from separate tabs and refuses stale recovery writes', () => {
  const store = new RecoveryStore(storage);
  store.write({ id: 'tab-a', name: 'Layout', source: '<svg/>', updatedAt: 20 });
  store.write({ id: 'tab-b', name: 'Diagram', source: '<svg>other</svg>', updatedAt: 30 });
  store.write({ id: 'tab-a', name: 'stale', source: 'old', updatedAt: 10 });
  expect(store.list().map(e => e.name)).toEqual(['Diagram', 'Layout']);
  store.remove('tab-a'); expect(store.list()).toHaveLength(1);
});
it('ignores malformed records without deleting other data', () => {
  storage.setItem('gp5-recovery:bad', '{'); storage.setItem('settings', 'keep');
  expect(new RecoveryStore(storage).list()).toEqual([]);
  expect(storage.getItem('settings')).toBe('keep');
});
it('reports storage failure to the caller instead of pretending a recovery was saved', () => {
  const store = new RecoveryStore({ getItem: () => null, setItem: () => { throw new Error('Quota exceeded'); } } as unknown as Storage);
  expect(() => store.write({ id: 'one', name: 'Large', source: 'svg', updatedAt: 1 })).toThrow('Quota exceeded');
});

