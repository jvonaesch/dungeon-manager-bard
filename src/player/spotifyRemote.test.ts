import { describe, expect, it } from 'vitest';
import { createSpotifyRemoteBackend, chooseDevice, chosenDevice, listDevices } from './spotifyRemote';
import { sdkPlayerAvailable } from './spotifyMode';
import { describeSpotifyError, SCOPES } from '../providers/spotify';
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
    await wait(5);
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
    await wait(5);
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
    expect(events.filter((e) => e.type === 'ended')).toHaveLength(1);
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
    expect(events.some((e) => e.type === 'ended')).toBe(false);
    state = { is_playing: true, progress_ms: 1000, item: { uri: 'spotify:track:other', duration_ms: 1000 } };
    await wait();
    expect(events.filter((e) => e.type === 'ended')).toHaveLength(1);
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
  it('uses the SDK player only outside the desktop and Android apps', () => {
    expect(sdkPlayerAvailable({})).toBe(true);
    expect(sdkPlayerAvailable({ dungeonManagerDesktop: {} })).toBe(false);
    expect(sdkPlayerAvailable({ Capacitor: { isNativePlatform: () => true } })).toBe(false);
    expect(sdkPlayerAvailable({ Capacitor: { isNativePlatform: () => false } })).toBe(true);
  });

  it('explains a missing device and missing Premium, and asks for the playback scopes', () => {
    expect(describeSpotifyError(404, { reason: 'NO_ACTIVE_DEVICE' })).toMatch(/No Spotify device is active/);
    expect(describeSpotifyError(403, { reason: 'PREMIUM_REQUIRED' })).toMatch(/Premium/);
    expect(SCOPES).toContain('user-modify-playback-state');
    expect(SCOPES).toContain('user-read-playback-state');
  });
});
