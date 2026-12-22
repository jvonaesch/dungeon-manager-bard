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

  it('clears an error once the music keeps progressing', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1)]);
    f.emit({ type: 'error', message: 'The Spotify login expired. Log in again.' });
    f.emit({ type: 'time', position: 21, duration: 166 });
    expect(p.getState()).toMatchObject({ playing: true, error: undefined, position: 21 });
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

  it('queues songs ahead of next up, and moves them between the two lists', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    await p.playQueue([t(1), t(2), t(3), t(4)], 0);
    const ids = () => p.getState().queue.map((x) => x.id);
    const queued = () =>
      p
        .getState()
        .queue.filter((x) => x.queued)
        .map((x) => x.id);

    p.enqueue([t(7)]);
    p.enqueue([t(8)]); // after the song queued before it, ahead of next up
    expect([ids(), queued()]).toEqual([
      ['1', '7', '8', '2', '3', '4'],
      ['7', '8'],
    ]);

    p.moveTo(5, 'queue', 0); // next up -> into the queue, first
    expect([ids(), queued()]).toEqual([
      ['1', '4', '7', '8', '2', '3'],
      ['4', '7', '8'],
    ]);

    p.moveTo(2, 'next', 1); // out of the queue: among the songs coming from the list, second in next up
    expect([ids(), queued()]).toEqual([
      ['1', '4', '8', '2', '7', '3'],
      ['4', '8'],
    ]);

    p.moveTo(3, 'next', 5); // reorder inside next up: to the end
    expect(ids()).toEqual(['1', '4', '8', '7', '3', '2']);

    p.moveTo(0, 'next', 0); // the current song cannot be moved
    p.moveTo(99, 'next', 0);
    expect(ids()).toEqual(['1', '4', '8', '7', '3', '2']);
    expect(p.getState().index).toBe(0);

    await p.playQueue(p.getState().queue, 1); // a queued song stops being queued when it plays
    expect(p.getState().queue[1].queued).toBe(false);
  });

  it('starts the first song when queueing with nothing loaded', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, memoryStorage());
    p.enqueue([t(1), t(2)]);
    await Promise.resolve();
    expect(p.getState()).toMatchObject({ index: 0 });
    expect(f.log).toContain('load u1');
  });
});

describe('dropProvider', () => {
  it('removes the songs of a disconnected provider and stops when one of them plays', async () => {
    const fake = () => ({
      load() {},
      play: async () => {},
      pause() {},
      seek() {},
      setVolume() {},
      on: () => () => {},
    });
    const t = (id: string, provider: string) => ({ id, provider, title: id, url: `${provider}:${id}` });
    const p = createPlayer(fake, memoryStorage());
    await p.playQueue([t('a', 'local'), t('b', 'spotify'), t('c', 'local')], 0);
    p.dropProvider('spotify');
    expect(p.getState().queue.map((x) => x.id)).toEqual(['a', 'c']);
    expect(p.getState().index).toBe(0);
    await p.playQueue([t('a', 'local'), t('b', 'spotify')], 1);
    p.dropProvider('spotify');
    expect(p.getState().queue.map((x) => x.id)).toEqual(['a']);
    expect(p.getState().index).toBe(-1);
    expect(p.getState().playing).toBe(false);
  });
});
