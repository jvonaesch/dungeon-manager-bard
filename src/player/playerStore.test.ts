import { describe, expect, it } from 'vitest';
import { barVisible, createPlayer } from './playerStore';
import { memoryStorage, plainOrderStorage } from '../test/memoryStorage';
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
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue([t(1), t(2)]);
    expect(p.getState()).toMatchObject({ index: 0, playing: true });
    expect(barVisible(p.getState())).toBe(true);
    expect(f.log).toContain('load u1');
  });

  it('advances when a track ends and stops at the end', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue([t(1), t(2)]);
    f.emit({ type: 'ended' });
    expect(p.getState().index).toBe(1);
    f.emit({ type: 'ended' });
    expect(p.getState().playing).toBe(false);
  });

  it('asks Spotify to go on with the artist when the list is over (and only then)', async () => {
    const f = fake();
    const contexts: string[] = [];
    f.backend.playContext = async (c) => void contexts.push(c);
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue([{ ...t(1), artistId: 'a1' }]);
    f.emit({ type: 'ended' });
    expect(contexts).toEqual(['spotify:artist:a1']);
    expect(p.getState().index).toBe(-1);
    expect(f.log).not.toContain('pause');
    // Skipping past the last song asks for it too.
    await p.playQueue([{ ...t(1), artistId: 'a2' }]);
    p.next();
    expect(contexts).toEqual(['spotify:artist:a1', 'spotify:artist:a2']);
    // With the setting off the player just stops.
    p.setAutoplay(false);
    await p.playQueue([{ ...t(1), artistId: 'a1' }]);
    f.emit({ type: 'ended' });
    expect(contexts).toHaveLength(2);
    expect(f.log).toContain('pause');
  });

  it('repeats one or all', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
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
    const p = createPlayer(() => f.backend, plainOrderStorage());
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
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue([t(1)]);
    f.emit({ type: 'error', message: 'The Spotify login expired. Log in again.' });
    f.emit({ type: 'time', position: 21, duration: 166 });
    expect(p.getState()).toMatchObject({ playing: true, error: undefined, position: 21 });
  });

  it('reports backend errors', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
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
    const p = createPlayer((provider) => (provider === 'spotify' ? b.backend : a.backend), plainOrderStorage());
    await p.playQueue([t(1), { ...t(2), provider: 'spotify', url: 'spotify:track:2' }]);
    p.next();
    await Promise.resolve();
    expect(a.log).toContain('pause');
    expect(b.log).toContain('load spotify:track:2');
    a.emit({ type: 'ended' }); // a stale event of the inactive backend
    expect(p.getState().index).toBe(1);
  });

  it('continues with a playlist after the current song: only next up is replaced', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    const ids = () => p.getState().queue.map((x) => x.id);
    p.continueWith([t(9)]); // nothing loaded: it plays
    await Promise.resolve();
    expect(ids()).toEqual(['9']);
    await p.playQueue([t(1), t(2), t(3)], 0);
    p.enqueue([t(7)]);
    p.continueWith([t(20), t(21)]);
    expect(ids()).toEqual(['1', '7', '20', '21']); // 1 keeps playing, the queued 7 stays in front
    expect(p.getState().index).toBe(0);
    expect(
      p
        .getState()
        .queue.filter((x) => x.queued)
        .map((x) => x.id),
    ).toEqual(['7']);
    expect(f.log.filter((l) => l.startsWith('load'))).toEqual(['load u9', 'load u1']); // no restart
    p.setShuffle(true);
    p.continueWith([t(30), t(31), t(32)]);
    expect(ids().slice(0, 2)).toEqual(['1', '7']);
    expect(ids().slice(2).sort()).toEqual(['30', '31', '32']);
    p.setShuffle(false); // back to the playlist's own order
    expect(ids().slice(2)).toEqual(['30', '31', '32']);
  });

  it('plays a list after the current song with the setting, which is remembered next to the bar switch', async () => {
    const f = fake();
    const store = plainOrderStorage();
    const p = createPlayer(() => f.backend, store);
    await p.playQueue([t(1), t(2)], 0);
    await p.playList([t(5), t(6)]); // default: replaces what plays
    expect(p.getState().queue.map((x) => x.id)).toEqual(['5', '6']);
    p.setPlayAfterCurrent(true);
    p.setBarEnabled(false); // saving one setting keeps the other
    await p.playList([t(8), t(9)]);
    expect(p.getState().queue.map((x) => x.id)).toEqual(['5', '8', '9']);
    expect(p.getState().index).toBe(0);
    const again = createPlayer(() => f.backend, store);
    expect([again.getState().playAfterCurrent, again.getState().barEnabled]).toEqual([true, false]);
  });

  it('queues songs ahead of next up, and moves them between the two lists', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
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

    p.enqueue([t(9)], true); // to the top: right after the current song, before the songs queued earlier
    expect([ids(), queued()]).toEqual([
      ['1', '9', '7', '8', '2', '3', '4'],
      ['9', '7', '8'],
    ]);
    p.removeAt(1);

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
    const p = createPlayer(() => f.backend, plainOrderStorage());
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
    const p = createPlayer(fake, plainOrderStorage());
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

describe('shuffle', () => {
  const mk = (n: number): Track => ({ id: `${n}`, provider: 'local', title: `T${n}`, url: `u${n}` });
  const list = Array.from({ length: 12 }, (_, i) => mk(i + 1));
  const ids = (p: ReturnType<typeof createPlayer>) => p.getState().queue.map((x) => x.id);

  it('shuffles the songs still to come, keeps the played ones and the queue, and restores the order when switched off', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue(list, 1);
    p.enqueue([mk(99)]);
    const before = ids(p);
    p.setShuffle(true);
    const shuffledIds = ids(p);
    expect(p.getState().shuffle).toBe(true);
    expect(shuffledIds.slice(0, 4)).toEqual(['1', '2', '99', shuffledIds[3]]); // played, current, then the queued song
    expect([...shuffledIds].sort()).toEqual([...before].sort()); // nothing lost
    expect(p.getState().queue[p.getState().index].id).toBe('2'); // still playing the same song
    p.setShuffle(false);
    expect(ids(p)).toEqual(before);
    expect(p.getState().shuffle).toBe(false);
  });

  it('is on by default, and what is chosen is remembered', async () => {
    const store = memoryStorage();
    const p = createPlayer(() => fake().backend, store);
    expect(p.getState().shuffle).toBe(true);
    await p.playQueue(list, 3);
    expect(ids(p)[0]).toBe('4'); // the chosen song first, the rest shuffled
    p.toggleShuffle();
    expect(createPlayer(() => fake().backend, store).getState().shuffle).toBe(false);
    p.toggleShuffle();
    expect(createPlayer(() => fake().backend, store).getState().shuffle).toBe(true);
  });

  it('starts a list with the chosen song and then plays the rest in random order while shuffle is on', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    p.toggleShuffle();
    await p.playQueue(list, 4);
    expect(p.getState().index).toBe(0);
    expect(ids(p)[0]).toBe('5');
    expect([...ids(p)].sort()).toEqual(list.map((x) => x.id).sort());
  });

  it('starts a list at a random song with shuffle on, at the first without', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue(list);
    expect(ids(p)[0]).toBe('1');
    p.setShuffle(true);
    const starts = new Set<string>();
    for (let i = 0; i < 40; i++) {
      await p.playQueue(list);
      starts.add(ids(p)[0]);
    }
    expect(starts.size).toBeGreaterThan(1); // random, not always the first
    expect([...starts].every((id) => list.some((x) => x.id === id))).toBe(true);
  });
});

describe('adopting a song that already plays on the device', () => {
  const spotifyTrack: Track = { id: 's', provider: 'spotify', title: 'S', url: 'spotify:track:s', duration: 200 };

  it('shows it as the current song without starting anything', () => {
    const log: string[] = [];
    const backend = {
      ...fake().backend,
      attach: (...a: unknown[]) => void log.push(`attach ${a.slice(0, 4).join(' ')}`),
    };
    const p = createPlayer(() => backend, plainOrderStorage());
    p.adopt(spotifyTrack, 42, true);
    expect(p.getState()).toMatchObject({ index: 0, playing: true, position: 42, duration: 200 });
    expect(p.getState().queue).toEqual([spotifyTrack]);
    expect(log).toEqual(['attach spotify:track:s 42 200 true']);
    expect(barVisible(p.getState())).toBe(true);
  });

  it('leaves a player alone that has something loaded, or a backend that cannot attach', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    p.adopt(spotifyTrack, 1, true); // no attach on this backend
    expect(p.getState().index).toBe(-1);
    const g = { ...fake().backend, attach() {} };
    const q = createPlayer(() => g, plainOrderStorage());
    await q.playQueue([t(1)]);
    q.adopt(spotifyTrack, 1, true);
    expect(q.getState().queue).toHaveLength(1);
  });
});

describe('runs of Spotify songs the device plays by itself', () => {
  const sp = (n: number): Track => ({ id: `s${n}`, provider: 'spotify', title: `S${n}`, url: `spotify:track:${n}` });
  function runner() {
    const f = fake();
    const log: string[] = [];
    const backend: AudioBackend = {
      ...f.backend,
      loadRun: (u) => void log.push(`run ${u.join(',')}`),
      reloadRun: (u, pos) => void log.push(`reload ${u.join(',')} @${pos}`),
    };
    return { backend, log, emit: f.emit };
  }
  const urls = (...n: number[]) => n.map((i) => `spotify:track:${i}`).join(',');

  it('hands consecutive Spotify songs to the device and stops the run at a local file', async () => {
    const r = runner();
    const p = createPlayer(() => r.backend, plainOrderStorage());
    await p.playQueue([sp(1), sp(2), t(3), sp(4)]);
    expect(r.log).toContain(`run ${urls(1, 2)}`);
  });

  it('follows the device to the next song, and plays the local file after the run', async () => {
    const r = runner();
    const p = createPlayer(() => r.backend, plainOrderStorage());
    await p.playQueue([sp(1), sp(2), t(3)]);
    r.emit({ type: 'advanced', url: 'spotify:track:2' });
    expect(p.getState().index).toBe(1);
    r.emit({ type: 'ended' });
    expect(p.getState().index).toBe(2);
  });

  it('sends the run again when the songs to come change, and plays one by one when repeating one song', async () => {
    const r = runner();
    const p = createPlayer(() => r.backend, plainOrderStorage());
    await p.playQueue([sp(1), sp(2)]);
    p.enqueue([sp(9)], true);
    expect(r.log.at(-1)).toBe(`reload ${urls(1, 9, 2)} @0`);
    p.cycleRepeat();
    p.cycleRepeat(); // repeat one
    expect(r.log.at(-1)).toBe(`reload ${urls(1)} @0`);
  });
});

describe('previousTrack', () => {
  it('plays the song before again whatever the position, and restarts the first one', async () => {
    const f = fake();
    const p = createPlayer(() => f.backend, plainOrderStorage());
    await p.playQueue([t(1), t(2), t(3)], 2);
    p.seek(50);
    p.previousTrack();
    expect(p.getState().index).toBe(1);
    p.previousTrack();
    expect(p.getState().index).toBe(0);
    p.previousTrack();
    expect(p.getState().index).toBe(0);
    expect(f.log).toContain('seek 0');
  });
});

describe('the device plays something else in the middle of the run', () => {
  const sp = (n: number): Track => ({ id: `s${n}`, provider: 'spotify', title: `S${n}`, url: `spotify:track:${n}` });
  function runner() {
    const f = fake();
    const log: string[] = [];
    const backend: AudioBackend = {
      ...f.backend,
      loadRun: () => {},
      reloadRun: () => {},
      attach: (u, _p, _d, playing, following = []) => void log.push(`attach ${u} ${playing} ${following.join(',')}`),
      release: () => void log.push('release'),
    };
    return { backend, log, emit: f.emit };
  }

  it('follows it when it is a song of the queue', async () => {
    const r = runner();
    const p = createPlayer(() => r.backend, plainOrderStorage());
    await p.playQueue([sp(1), sp(2), sp(3), sp(4)]);
    r.emit({ type: 'external', url: 'spotify:track:3' });
    expect(p.getState()).toMatchObject({ index: 2, playing: true });
    expect(r.log.at(-1)).toBe('attach spotify:track:3 true spotify:track:4');
  });

  it('lets go (and does not stop the music) when it is not in the queue', async () => {
    const r = runner();
    const p = createPlayer(() => r.backend, plainOrderStorage());
    await p.playQueue([sp(1), sp(2), sp(3)]);
    r.emit({ type: 'external', url: 'spotify:track:99' });
    expect(p.getState().index).toBe(-1);
    expect(r.log.at(-1)).toBe('release');
  });
});
