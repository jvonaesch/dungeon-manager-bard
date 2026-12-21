import { describe, expect, it } from 'vitest';
import { createPlayer } from './playerStore';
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
    const p = createPlayer(() => f.backend);
    await p.playQueue([t(1), t(2)]);
    expect(p.getState()).toMatchObject({ index: 0, playing: true, barOpen: true });
    expect(f.log).toContain('load u1');
  });

  it('advances when a track ends and stops at the end', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend);
    await p.playQueue([t(1), t(2)]);
    f.emit({ type: 'ended' });
    expect(p.getState().index).toBe(1);
    f.emit({ type: 'ended' });
    expect(p.getState().playing).toBe(false);
  });

  it('repeats one or all', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend);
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
    const p = createPlayer(() => f.backend);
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
    const p = createPlayer(() => f.backend);
    await p.playQueue([t(1)]);
    f.emit({ type: 'error', message: 'bad' });
    expect(p.getState()).toMatchObject({ playing: false, error: 'bad' });
  });
});
