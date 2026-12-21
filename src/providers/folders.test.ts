import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../test/memoryStorage';
import { createFolders, inFolder, unfiled } from './folders';
import type { LibraryItem } from './spotifyLibrary';

const pl = (id: string): LibraryItem => ({ kind: 'playlist', id, title: id });

describe('playlist folders', () => {
  it('creates, files, remembers and deletes', () => {
    const store = memoryStorage();
    const f = createFolders(store);
    expect(f.create('  ')).toBeNull();
    const boss = f.create('Boss fights')!;
    f.file('a', boss.id);
    const items = [pl('a'), pl('b')];
    expect(inFolder(items, f.getState(), boss.id).map((i) => i.id)).toEqual(['a']);
    expect(unfiled(items, f.getState()).map((i) => i.id)).toEqual(['b']);

    expect(createFolders(store).getState().folders).toEqual([boss]); // remembered

    f.file('a', null);
    expect(unfiled(items, f.getState())).toHaveLength(2);
    f.file('a', boss.id);
    f.remove(boss.id);
    expect(unfiled(items, f.getState())).toHaveLength(2); // its playlists are back in the library
    expect(f.getState().filed).toEqual({});
  });
});
