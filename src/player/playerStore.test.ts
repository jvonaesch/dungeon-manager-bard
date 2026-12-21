import { describe, expect, it } from 'vitest';
import { barVisible, createPlayer } from './playerStore';
import { memoryStorage } from '../test/memoryStorage';
import type { AudioBackend, BackendEvent, Track } from './types';

function fake() {
  let listener: (e: BackendEvent) => void = () => {};
  const log: string[] = [];
  const backend: AudioBackend = {
    load: (u) => log.push(`load ${u}`),
    play: async () => void log.push('play'),
    pause: () => void log.push('pause'),
    seek: (s) => void log.push(`seek ${s}`),
    setVolume: (v) => void log.push(`vol ${v}`),
    on: (l) => {
      listener = l;
      return () => {};
    },
  };
  return { backend, log, emit: (e: BackendEvent) => listener(e) };
}
const t = (n: number): Track => ({ id: `${n}`, provider: 'local', title: `T${n}`, url: `u${n}` });

describe('player', () => {
  it('plays a queue and opens the bar', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1), t(2)]);
    expect(p.getState()).toMatchObject({ index: 0, playing: true });
    expect(barVisible(p.getState())).toBe(true);
    expect(f.log).toContain('load u1');
  });

  it('advances when a track ends and stops at the end', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1), t(2)]);
    f.emit({ type: 'ended' });
    expect(p.getState().index).toBe(1);
    f.emit({ type: 'ended' });
    expect(p.getState().playing).toBe(false);
  });

  it('repeats one or all', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1), t(2)], 1);
    p.cycleRepeat();
    f.emit({ type: 'ended' });
    expect(p.getState().index).toBe(0);
    p.cycleRepeat();
    f.emit({ type: 'ended' });
    expect(p.getState().index).toBe(0);
  });

  it('toggles, seeks and clamps the volume', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1)]);
    p.toggle();
    expect(p.getState().playing).toBe(false);
    p.seek(12);
    expect(p.getState().position).toBe(12);
    p.setVolume(3);
    expect(p.getState().volume).toBe(1);
  });

  it('reports backend errors', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1)]);
    f.emit({ type: 'error', message: 'bad' });
    expect(p.getState()).toMatchObject({ playing: false, error: 'bad' });
  });

  it('shows the bar while a track is loaded, not at the end, and not when switched off', async () => {
    const f = fake();
    const store = memoryStorage();
    const p = createPlayer(() => f.backend, store);
    expect(barVisible(p.getState())).toBe(false);
    await p.playQueue([t(1)]);
    p.toggle();
    expect(barVisible(p.getState())).toBe(true); // paused: still there
    p.setBarEnabled(false);
    expect(barVisible(p.getState())).toBe(false);
    expect(createPlayer(() => f.backend, store).getState().barEnabled).toBe(false); // remembered
    p.setBarEnabled(true);
    f.emit({ type: 'ended' });
    expect(barVisible(p.getState())).toBe(false);
  });

  it('uses one backend per provider and pauses the other when switching', async () => {
    const a = fake();
    const b = fake();
    const p = createPlayer((provider) => (provider === 'spotify' ? b.backend : a.backend), memoryStorage());
    await p.playQueue([t(1), { ...t(2), provider: 'spotify', url: 'spotify:track:2' }]);
    p.next();
    await Promise.resolve();
    expect(a.log).toContain('pause');
    expect(b.log).toContain('load spotify:track:2');
    a.emit({ type: 'ended' }); // a stale event of the inactive backend
    expect(p.getState().index).toBe(1);
  });

  it('moves tracks in the queue and keeps what plays', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1), t(2), t(3), t(4)], 1);
    const ids = () => p.getState().queue.map((x) => x.id);
    p.move(3, 2); // below the current one: the current stays
    expect([ids(), p.getState().index]).toEqual([['1', '2', '4', '3'], 1]);
    p.move(3, 0); // from after to before the current one
    expect([ids(), p.getState().index]).toEqual([['3', '1', '2', '4'], 2]);
    p.move(0, 3); // from before to after the current one
    expect([ids(), p.getState().index]).toEqual([['1', '2', '4', '3'], 1]);
    p.move(1, 3); // the current one itself
    expect([ids(), p.getState().index]).toEqual([['1', '4', '3', '2'], 3]);
    p.move(9, 0); // out of range: ignored
    expect(ids()).toEqual(['1', '4', '3', '2']);
  });
});
