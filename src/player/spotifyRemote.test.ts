import { describe, expect, it } from 'vitest';
import { SpotifyError } from '../providers/spotify';
import { createSpotifyRemoteBackend, chooseDevice, chosenDevice, listDevices } from './spotifyRemote';
import { mobileBrowser, sdkPlayerAvailable } from './spotifyMode';
import { describeSpotifyError, scopesFor } from '../providers/spotify';
import type { BackendEvent } from './types';

type Call = { path: string; method?: string; body?: unknown };
function setup(answer: (path: string) => unknown = () => undefined, device = '') {
  const calls: Call[] = [];
  const events: BackendEvent[] = [];
  const backend = createSpotifyRemoteBackend({
    request: (async (path: string, init: { method?: string; body?: unknown } = {}) => {
      calls.push({ path, ...init });
      const a = answer(path);
      if (a instanceof Error) throw a;
      return a;
    }) as never,
    device: () => device,
    pollMs: 5,
    tickMs: 5,
    debounceMs: 1,
    settleMs: 0,
  });
  backend.on((e) => events.push(e));
  return { backend, calls, events };
}
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('Spotify remote backend', () => {
  it('starts a track on the chosen device, then pauses, resumes and seeks', async () => {
    const { backend, calls } = setup(() => undefined, 'dev1');
    backend.load('spotify:track:a');
    await backend.play();
    expect(calls[0]).toEqual({
      path: '/me/player/play?device_id=dev1',
      method: 'PUT',
      body: { uris: ['spotify:track:a'] },
    });
    backend.pause();
    await backend.play();
    backend.seek(12.5);
    await wait(40); // well past the 1 ms debounce, also on a slow runner
    expect(calls.map((c) => c.path).filter((p) => p !== '/me/player')).toEqual([
      '/me/player/play?device_id=dev1',
      '/me/player/pause?device_id=dev1',
      '/me/player/play?device_id=dev1',
      '/me/player/seek?device_id=dev1&position_ms=12500',
    ]);
  });

  it('uses the active device when none is chosen, and leaves the volume alone until the user changes it', async () => {
    const { backend, calls } = setup();
    backend.setVolume(0.8);
    backend.load('spotify:track:a');
    await backend.play();
    backend.setVolume(0.5);
    await wait(40); // well past the 1 ms debounce, also on a slow runner
    expect(calls.map((c) => c.path).filter((p) => p !== '/me/player')).toEqual([
      '/me/player/play',
      '/me/player/volume?volume_percent=50',
    ]);
  });

  it('reports the position and notices the end of a track', async () => {
    let state: unknown = { is_playing: true, progress_ms: 4000, item: { uri: 'spotify:track:a', duration_ms: 180000 } };
    const { backend, events } = setup((p) => (p === '/me/player' ? state : undefined));
    backend.load('spotify:track:a');
    await backend.play();
    await wait();
    expect(events).toContainEqual({ type: 'time', position: 4, duration: 180 });
    state = { is_playing: false, progress_ms: 0, item: { uri: 'spotify:track:a', duration_ms: 180000 } };
    await wait();
    expect(events.filter((e) => e.type === 'ended' || e.type === 'external')).toHaveLength(1);
  });

  it('counts another song or nothing playing as ended, a pause in the middle as not', async () => {
    let state: unknown = {
      is_playing: false,
      progress_ms: 50000,
      item: { uri: 'spotify:track:a', duration_ms: 180000 },
    };
    const { backend, events } = setup((p) => (p === '/me/player' ? state : undefined));
    backend.load('spotify:track:a');
    await backend.play();
    await wait();
    expect(events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(false);
    state = { is_playing: true, progress_ms: 1000, item: { uri: 'spotify:track:other', duration_ms: 1000 } };
    await wait();
    expect(events.filter((e) => e.type === 'ended' || e.type === 'external')).toHaveLength(1);
  });

  it('throws the readable error when starting fails', async () => {
    const { backend } = setup(() => new Error('No Spotify device is active.'));
    backend.load('spotify:track:a');
    await expect(backend.play()).rejects.toThrow('No Spotify device is active.');
  });
});

describe('devices', () => {
  it('lists controllable devices and remembers the choice', async () => {
    const devices = await listDevices((async () => ({
      devices: [
        { id: 'a', name: 'Phone', type: 'Smartphone', is_active: true },
        { id: 'b', name: 'TV', type: 'TV', is_active: false, is_restricted: true },
        { id: null, name: 'Odd', type: 'Computer', is_active: false },
      ],
    })) as never);
    expect(devices).toEqual([{ id: 'a', name: 'Phone', type: 'Smartphone', active: true, volumeSupported: true }]);
    const store = new Map<string, string>();
    const s = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    chooseDevice('a', s);
    expect(chosenDevice(s)).toBe('a');
    chooseDevice('', s);
    expect(chosenDevice(s)).toBe('');
  });
});

describe('mode and messages', () => {
  it('recognises a mobile browser', () => {
    expect(mobileBrowser({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36' })).toBe(true);
    expect(
      mobileBrowser({ userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130', userAgentData: { mobile: false } }),
    ).toBe(false);
    expect(mobileBrowser({ userAgent: 'x', userAgentData: { mobile: true } })).toBe(true);
  });

  it('uses the SDK player only outside the desktop and Android apps', () => {
    expect(sdkPlayerAvailable('web', false)).toBe(true);
    expect(sdkPlayerAvailable('web', true)).toBe(false);
    expect(sdkPlayerAvailable('desktop')).toBe(false);
    expect(sdkPlayerAvailable('android')).toBe(false);
  });

  it('explains a missing device and missing Premium, and asks for the playback scopes', () => {
    expect(describeSpotifyError(404, { error: { reason: 'NO_ACTIVE_DEVICE' } })).toMatch(/No Spotify device is active/);
    expect(describeSpotifyError(403, { error: { reason: 'PREMIUM_REQUIRED' } })).toMatch(/Premium/);
    expect(scopesFor(false)).toContain('user-modify-playback-state');
    expect(scopesFor(false)).toContain('user-read-playback-state');
    expect(scopesFor(false)).not.toContain('streaming');
    expect(scopesFor(true)).toContain('streaming');
    expect(scopesFor(true)).not.toContain('user-read-playback-state');
    for (const s of [true, false]) {
      expect(scopesFor(s)).not.toContain('user-read-email');
      expect(scopesFor(s)).not.toContain('user-read-private');
      expect(scopesFor(s)).not.toContain('playlist-read-collaborative');
    }
  });
});

describe('rate limits while polling', () => {
  const limited = (reason: string, retryAfter = 0) => new SpotifyError('Rate limited', 429, reason, retryAfter);

  it('stops polling for good when the quota is used up, and starts again on the next play', async () => {
    let polls = 0;
    let quota = true;
    const { backend, events } = setup((p) => {
      if (p !== '/me/player') return undefined;
      polls++;
      return quota
        ? limited('QUOTA_EXCEEDED')
        : { is_playing: true, progress_ms: 1000, item: { uri: 'spotify:track:a', duration_ms: 9000 } };
    });
    backend.load('spotify:track:a');
    await backend.play();
    await wait(60);
    expect(polls).toBe(1);
    expect(events.filter((e) => e.type === 'error')).toHaveLength(1);
    quota = false;
    await backend.play();
    await wait(30);
    expect(polls).toBeGreaterThan(1);
  });

  it('waits after another 429 instead of asking again at once', async () => {
    let polls = 0;
    const { backend } = setup((p) => {
      if (p !== '/me/player') return undefined;
      polls++;
      return limited('', 30);
    });
    backend.load('spotify:track:a');
    await backend.play();
    await wait(60);
    expect(polls).toBe(1);
  });
});

describe('request volume', () => {
  it('counts the position locally between polls and sends a seek or volume change once the slider rests', async () => {
    const calls: string[] = [];
    const backend = createSpotifyRemoteBackend({
      request: (async (path: string) => {
        calls.push(path);
        return path === '/me/player'
          ? { is_playing: true, progress_ms: 1000, item: { uri: 'spotify:track:a', duration_ms: 600000 } }
          : undefined;
      }) as never,
      device: () => '',
      pollMs: 10_000,
      tickMs: 5,
      debounceMs: 20,
    });
    const times: number[] = [];
    backend.on((e) => e.type === 'time' && times.push(e.position));
    backend.load('spotify:track:a');
    await backend.play();
    await wait(60);
    expect(calls.filter((c) => c === '/me/player')).toHaveLength(1);
    expect(times.length).toBeGreaterThan(3);
    expect(times[times.length - 1]).toBeGreaterThan(times[0]);
    backend.setVolume(0.8); // the player's own first call is ignored
    for (const v of [0.1, 0.2, 0.3]) backend.setVolume(v);
    for (const s of [10, 20, 30]) backend.seek(s);
    await wait(50);
    expect(calls.filter((c) => c.includes('/volume'))).toEqual(['/me/player/volume?volume_percent=30']);
    expect(calls.filter((c) => c.includes('/seek'))).toEqual(['/me/player/seek?position_ms=30000']);
  });
});

describe('Spotify remote backend: a run of songs', () => {
  it('sends the whole run, reports the step to the next song, and ends after the last', async () => {
    let now = 'spotify:track:a';
    let playing = true;
    const { backend, calls, events } = setup((path) =>
      path === '/me/player'
        ? { is_playing: playing, progress_ms: 1000, item: { uri: now, duration_ms: 200000 }, device: { id: 'd' } }
        : undefined,
    );
    backend.loadRun?.(['spotify:track:a', 'spotify:track:b']);
    await backend.play();
    expect(calls[0].body).toEqual({ uris: ['spotify:track:a', 'spotify:track:b'] });
    now = 'spotify:track:b';
    await wait(40);
    expect(events).toContainEqual({ type: 'advanced', url: 'spotify:track:b' });
    expect(events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(false);
    now = 'spotify:track:zzz'; // something else was started on the device
    await wait(40);
    expect(events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(true);
    playing = false;
  });

  it('sends a changed run again from the position it has reached', async () => {
    const { backend, calls } = setup();
    backend.loadRun?.(['spotify:track:a', 'spotify:track:b']);
    await backend.play();
    backend.reloadRun?.(['spotify:track:a', 'spotify:track:c'], 30);
    await wait(5);
    expect(calls.at(-1)).toMatchObject({
      method: 'PUT',
      body: { uris: ['spotify:track:a', 'spotify:track:c'], position_ms: 30000 },
    });
  });
});

describe('Spotify remote backend: Spotify is not open', () => {
  const noDevice = () => new SpotifyError('No device', 404, 'NO_ACTIVE_DEVICE', null);
  function closed(devicesAfter: number) {
    const calls: { path: string; method?: string }[] = [];
    let launched = 0;
    let lists = 0;
    const backend = createSpotifyRemoteBackend({
      request: (async (path: string, init: { method?: string } = {}) => {
        calls.push({ path, method: init.method });
        if (path === '/me/player/devices') {
          return {
            devices:
              ++lists > devicesAfter ? [{ id: 'phone', name: 'Phone', type: 'Smartphone', is_active: false }] : [],
          };
        }
        if (path === '/me/player/play' && !launched) throw noDevice();
        return undefined;
      }) as never,
      device: () => '',
      launch: () => void launched++,
      launchWaitMs: 200,
      launchEveryMs: 5,
      pollMs: 1000,
      tickMs: 1000,
    });
    return { backend, calls, launched: () => launched };
  }

  it('opens Spotify, waits for it to show up as a device and plays on it', async () => {
    const t = closed(2);
    t.backend.load('spotify:track:a');
    await t.backend.play();
    expect(t.launched()).toBe(1);
    expect(t.calls.at(-1)).toEqual({ path: '/me/player/play?device_id=phone', method: 'PUT' });
  });

  it('gives the original error when Spotify never shows up', async () => {
    const t = closed(1000);
    t.backend.load('spotify:track:a');
    await expect(t.backend.play()).rejects.toThrow('No device');
  });

  it('sets the position again after a resent run, for devices that start over', async () => {
    const calls: { path: string; method?: string }[] = [];
    const backend = createSpotifyRemoteBackend({
      request: (async (path: string, init: { method?: string } = {}) => {
        calls.push({ path, method: init.method });
        return undefined;
      }) as never,
      device: () => '',
      resumeMs: 5,
      pollMs: 1000,
      tickMs: 1000,
    });
    backend.loadRun?.(['spotify:track:a', 'spotify:track:b']);
    await backend.play();
    backend.reloadRun?.(['spotify:track:a', 'spotify:track:c'], 30);
    await wait(40);
    expect(calls.some((c) => c.path.startsWith('/me/player/seek?position_ms=30'))).toBe(true);
  });
});

describe('Spotify remote backend: a changed run waits for the end of the song', () => {
  function playing() {
    const calls: { path: string; method?: string; body?: unknown }[] = [];
    const events: BackendEvent[] = [];
    let now = 'spotify:track:a';
    const started = Date.now();
    const backend = createSpotifyRemoteBackend({
      settleMs: 0,
      waitUnderS: 0.2,
      endBeforeS: 0.1,
      request: (async (path: string, init: { method?: string; body?: unknown } = {}) => {
        calls.push({ path, ...init });
        if (path === '/me/player') {
          return {
            is_playing: true,
            progress_ms: Date.now() - started,
            item: { uri: now, duration_ms: 600 },
            device: { id: 'd' },
          };
        }
        return undefined;
      }) as never,
      device: () => '',
      pollMs: 10,
      tickMs: 10,
      debounceMs: 1,
      resumeMs: 5,
    });
    backend.on((e) => events.push(e));
    return { backend, calls, events, setNow: (u: string) => (now = u) };
  }
  const puts = (calls: { path: string; method?: string; body?: unknown }[]) =>
    calls.filter((c) => c.path.startsWith('/me/player/play'));

  it('does not send the new run while the song plays, and sends it at the end of the song', async () => {
    const t = playing();
    t.backend.loadRun?.(['spotify:track:a', 'spotify:track:b']);
    await t.backend.play();
    await wait(30); // a poll tells the duration
    t.backend.reloadRun?.(['spotify:track:a', 'spotify:track:c', 'spotify:track:d'], 0.03);
    await wait(30);
    expect(puts(t.calls)).toHaveLength(1); // only the start: no stutter
    t.setNow('spotify:track:b'); // the device went on by itself with the old run
    await wait(700);
    expect(puts(t.calls).at(-1)?.body).toEqual({ uris: ['spotify:track:c', 'spotify:track:d'] });
    expect(t.events).toContainEqual({ type: 'advanced', url: 'spotify:track:c' });
    expect(t.events).not.toContainEqual({ type: 'advanced', url: 'spotify:track:b' });
  });

  it('ends instead when nothing is left to follow', async () => {
    const t = playing();
    t.backend.loadRun?.(['spotify:track:a', 'spotify:track:b']);
    await t.backend.play();
    await wait(30);
    t.backend.reloadRun?.(['spotify:track:a'], 0.03);
    t.setNow('spotify:track:b');
    await wait(700);
    expect(t.events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(true);
    expect(puts(t.calls)).toHaveLength(1);
  });

  it('sends a waiting run when a paused song resumes', async () => {
    const t = playing();
    t.backend.loadRun?.(['spotify:track:a', 'spotify:track:b']);
    await t.backend.play();
    await wait(30);
    t.backend.reloadRun?.(['spotify:track:a', 'spotify:track:c'], 0.03);
    t.backend.pause();
    await t.backend.play();
    expect(puts(t.calls).at(-1)?.body).toMatchObject({ uris: ['spotify:track:a', 'spotify:track:c'] });
  });
});

describe('Spotify remote backend: no false ends', () => {
  function device(answer: () => unknown, settleMs = 0) {
    const events: BackendEvent[] = [];
    const backend = createSpotifyRemoteBackend({
      request: (async (path: string) => (path === '/me/player' ? answer() : undefined)) as never,
      device: () => '',
      pollMs: 5,
      tickMs: 5,
      settleMs,
    });
    backend.on((e) => events.push(e));
    return { backend, events };
  }
  const item = (uri: string, linked?: string) => ({
    is_playing: true,
    progress_ms: 5000,
    item: { uri, duration_ms: 200000, ...(linked ? { linked_from: { uri: linked } } : {}) },
  });

  it('does not end a song the device plays under a relinked URI', async () => {
    const t = device(() => item('spotify:track:relinked', 'spotify:track:a'));
    t.backend.load('spotify:track:a');
    await t.backend.play();
    await wait(60);
    expect(t.events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(false);
  });

  it('waits after a play command while the device still shows the old song, but not for another song', async () => {
    let shown = 'spotify:track:old';
    const t = device(() => item(shown), 10_000);
    t.backend.load('spotify:track:old');
    await t.backend.play();
    t.backend.load('spotify:track:a');
    await t.backend.play();
    await wait(60);
    expect(t.events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(false); // still shows the old song
    shown = 'spotify:track:other'; // a skip made in the Spotify app, or a short song that is over
    await wait(80);
    expect(t.events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(true);
  });

  it('needs the end to be reported twice', async () => {
    let answers = 0;
    const t = device(() => (++answers === 2 ? item('spotify:track:odd') : item('spotify:track:a')));
    t.backend.load('spotify:track:a');
    await t.backend.play();
    await wait(80);
    expect(t.events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(false);
  });
});

describe('Spotify remote backend: skipping back quickly', () => {
  it('does not follow the device to the song it still shows from before the commands', async () => {
    const events: BackendEvent[] = [];
    const backend = createSpotifyRemoteBackend({
      // The device is slow: it still plays song X (where the user started) after two quick skips back.
      request: (async (path: string) =>
        path === '/me/player'
          ? { is_playing: true, progress_ms: 5000, item: { uri: 'spotify:track:x', duration_ms: 200000 } }
          : undefined) as never,
      device: () => '',
      pollMs: 5,
      tickMs: 5,
      settleMs: 10_000,
    });
    backend.on((e) => events.push(e));
    backend.loadRun?.(['spotify:track:x', 'spotify:track:y']);
    await backend.play();
    // Back once: the run starts with the song before X, X follows it.
    backend.loadRun?.(['spotify:track:w', 'spotify:track:x', 'spotify:track:y']);
    await backend.play();
    // Back again: one more song before.
    backend.loadRun?.(['spotify:track:v', 'spotify:track:w', 'spotify:track:x', 'spotify:track:y']);
    await backend.play();
    await wait(80);
    expect(events.some((e) => e.type === 'advanced')).toBe(false);
    expect(events.some((e) => e.type === 'ended' || e.type === 'external')).toBe(false);
  });
});

describe('Spotify remote backend: the device went on while Bard was away', () => {
  function device(state: () => { uri: string; playing?: boolean; progress?: number }, settleMs = 0) {
    const events: BackendEvent[] = [];
    const calls: { path: string; method?: string; body?: unknown }[] = [];
    const backend = createSpotifyRemoteBackend({
      request: (async (path: string, init: { method?: string; body?: unknown } = {}) => {
        calls.push({ path, ...init });
        if (path !== '/me/player') return undefined;
        const s = state();
        return {
          is_playing: s.playing ?? true,
          progress_ms: s.progress ?? 5000,
          item: { uri: s.uri, duration_ms: 200000 },
        };
      }) as never,
      device: () => '',
      pollMs: 5,
      tickMs: 5,
      settleMs,
    });
    backend.on((e) => events.push(e));
    return { backend, events, calls };
  }
  const t = (n: string) => `spotify:track:${n}`;

  it('follows a song that plays in the middle of the run instead of ending (no fight with the device)', async () => {
    const d = device(() => ({ uri: t('zzz') })); // not in the run: changed in the Spotify app
    d.backend.loadRun?.([t('a'), t('b'), t('c')]);
    await d.backend.play();
    await wait(80);
    expect(d.events).toContainEqual({ type: 'external', url: t('zzz') });
    expect(d.events.some((e) => e.type === 'ended' || (e.type === 'external' && e.ended))).toBe(false);
    const plays = d.calls.filter((c) => c.path.startsWith('/me/player/play'));
    expect(plays).toHaveLength(1); // Bard sent nothing after the start
  });

  it('still ends when the last song of the run is followed by something else', async () => {
    const d = device(() => ({ uri: t('zzz') }));
    d.backend.loadRun?.([t('a')]);
    await d.backend.play();
    await wait(80);
    expect(d.events.some((e) => e.type === 'external' && e.ended)).toBe(true);
  });

  it('sends a waiting run from the song the device is on, without going back', async () => {
    let on = t('a');
    const d = device(() => ({ uri: on, progress: 7000 }));
    d.backend.loadRun?.([t('a'), t('b'), t('c')]);
    await d.backend.play();
    await wait(30);
    d.backend.reloadRun?.([t('a'), t('b'), t('x')], 0.02);
    on = t('b'); // the device went on while Bard was away
    await wait(60);
    const plays = d.calls.filter((c) => c.path.startsWith('/me/player/play'));
    expect(plays.at(-1)?.body).toEqual({ uris: [t('b'), t('x')], position_ms: 7000 });
    expect(d.events).toContainEqual({ type: 'advanced', url: t('b') });
  });

  it('does not follow a song of the run that the device shows while it is still switching', async () => {
    const d = device(() => ({ uri: t('b') }), 10_000);
    d.backend.loadRun?.([t('a'), t('b'), t('c')]);
    await d.backend.play();
    await wait(80);
    expect(d.events.some((e) => e.type === 'advanced' || e.type === 'external' || e.type === 'ended')).toBe(false);
  });
});
