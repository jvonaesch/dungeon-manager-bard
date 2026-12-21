import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../test/memoryStorage';
import { createPins, pinKey, pinnedFirst } from './pins';

const item = (kind: 'playlist' | 'artist', id: string) => ({ kind, id });

describe('pins', () => {
  it('toggles, remembers and puts pinned items first in pinning order', () => {
    const store = memoryStorage();
    const p = createPins(store);
    const [a, b, c] = [item('playlist', 'a'), item('artist', 'b'), item('playlist', 'c')];
    p.toggle(pinKey(c));
    p.toggle(pinKey(b));
    expect(pinnedFirst([a, b, c], p.getState())).toEqual([c, b, a]);
    expect(createPins(store).getState()).toEqual(['playlist:c', 'artist:b']); // remembered
    p.toggle(pinKey(c));
    expect(pinnedFirst([a, b, c], p.getState())).toEqual([b, a, c]);
  });
});
