import { describe, expect, it } from 'vitest';
import { createSpotifyBackend, type SdkNamespace, type SdkState } from './spotifyBackend';
import type { BackendEvent } from './types';

function setup() {
  const handlers = new Map<string, (p: never) => void>();
  const log: string[] = [];
  let state: SdkState | null = null;
  const sdk = {
    Player: class {
      addListener(e: string, cb: (p: never) => void) {
        handlers.set(e, cb);
        if (e === 'ready') queueMicrotask(() => cb({ device_id: 'dev' } as never));
      }
      connect = async () => true;
      disconnect() {}
      pause = async () => void log.push('pause');
      resume = async () => void log.push('resume');
      seek = async (ms: number) => void log.push(`seek ${ms}`);
      setVolume = async (v: number) => void log.push(`vol ${v}`);
      getCurrentState = async () => state;
      activateElement = async () => {};
    },
  } as unknown as SdkNamespace;
  const events: BackendEvent[] = [];
  const backend = createSpotifyBackend({
    loadSdk: async () => sdk,
    token: async () => 't',
    startTrack: async (device, uri) => void log.push(`start ${device} ${uri}`),
    pollMs: 5,
  });
  backend.on((e) => events.push(e));
  return {
    backend,
    log,
    events,
    emit: (e: string, p: unknown) => handlers.get(e)!(p as never),
    setState: (s: SdkState) => (state = s),
  };
}
const st = (over: Partial<SdkState> = {}, prev: string[] = []): SdkState => ({
  paused: false,
  position: 1500,
  duration: 187000,
  track_window: { current_track: { uri: 'spotify:track:a' }, previous_tracks: prev.map((uri) => ({ uri })) },
  ...over,
});

describe('Spotify backend', () => {
  it('starts a track on the Bard device, then resumes and seeks', async () => {
    const t = setup();
    t.backend.load('spotify:track:a');
    await t.backend.play();
    expect(t.log).toEqual(['start dev spotify:track:a']);
    t.backend.pause();
    await t.backend.play();
    t.backend.seek(12);
    await Promise.resolve();
    expect(t.log).toContain('resume');
    expect(t.log).toContain('seek 12000');
  });

  it('reports the position and the end of a track', async () => {
    const t = setup();
    t.backend.load('spotify:track:a');
    await t.backend.play();
    t.emit('player_state_changed', st());
    expect(t.events).toContainEqual({ type: 'time', position: 1.5, duration: 187 });
    t.emit('player_state_changed', st({ paused: true, position: 0 }, ['spotify:track:a']));
    expect(t.events.filter((e) => e.type === 'ended')).toHaveLength(1);
    t.emit('player_state_changed', st({ paused: true, position: 0 }, ['spotify:track:a']));
    expect(t.events.filter((e) => e.type === 'ended')).toHaveLength(1);
  });

  it('polls the position while playing', async () => {
    const t = setup();
    t.backend.load('spotify:track:a');
    await t.backend.play();
    t.setState(st({ position: 4000 }));
    t.emit('player_state_changed', st());
    await new Promise((r) => setTimeout(r, 30));
    expect(t.events).toContainEqual({ type: 'time', position: 4, duration: 187 });
  });

  it('explains missing Premium', async () => {
    const t = setup();
    t.backend.load('spotify:track:a');
    await t.backend.play();
    t.emit('account_error', { message: 'x' });
    expect(t.events).toContainEqual({ type: 'error', message: expect.stringMatching(/Premium/) });
  });
});
