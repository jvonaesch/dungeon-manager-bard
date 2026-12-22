import { spotifyRequest } from '../providers/spotify';
import type { AudioBackend, BackendEvent } from './types';

const DEVICE_KEY = 'bard.spotify.device';

export interface SpotifyDevice {
  id: string;
  name: string;
  type: string;
  active: boolean;
  volumeSupported: boolean;
}

interface ApiDevice {
  id: string | null;
  name: string;
  type: string;
  is_active: boolean;
  is_restricted?: boolean;
  supports_volume?: boolean;
}

/** The device the user chose for playback (empty: whichever Spotify device is active). */
export const chosenDevice = (store: Pick<Storage, 'getItem'> = localStorage): string => store.getItem(DEVICE_KEY) ?? '';
export function chooseDevice(id: string, store: Pick<Storage, 'setItem' | 'removeItem'> = localStorage) {
  if (id) store.setItem(DEVICE_KEY, id);
  else store.removeItem(DEVICE_KEY);
}

/** The user's Spotify devices (`GET /me/player/devices`); restricted ones cannot be controlled and are left out. */
export async function listDevices(request: typeof spotifyRequest = spotifyRequest): Promise<SpotifyDevice[]> {
  const { devices } = await request<{ devices: ApiDevice[] }>('/me/player/devices');
  return devices
    .filter((d) => d.id && !d.is_restricted)
    .map((d) => ({
      id: d.id as string,
      name: d.name,
      type: d.type,
      active: d.is_active,
      volumeSupported: d.supports_volume !== false,
    }));
}

interface PlayerStateAnswer {
  is_playing: boolean;
  progress_ms: number | null;
  item?: { uri: string; duration_ms: number; name?: string } | null;
  device?: { id: string | null; name: string };
}

export interface RemoteDeps {
  request?: typeof spotifyRequest;
  device?: () => string;
  /** How often the position is read while playing, in milliseconds. */
  pollMs?: number;
}

/**
 * Plays Spotify tracks by controlling one of the user's Spotify devices (their phone or computer app, a speaker) through
 * the Web API: no sound is produced in Bard, so it works where the Web Playback SDK cannot (desktop and Android apps).
 * Needs Premium. A track is started with `PUT /me/player/play`, the position is polled (`GET /me/player`); a track that
 * is no longer the current one, or that stopped at its end, counts as ended. Each track is played on its own, so the
 * queue and repeat stay with the player store.
 */
export function createSpotifyRemoteBackend(deps: RemoteDeps = {}): AudioBackend {
  const request = deps.request ?? spotifyRequest;
  const device = deps.device ?? (() => chosenDevice());
  const listeners = new Set<(e: BackendEvent) => void>();
  const emit = (e: BackendEvent) => listeners.forEach((l) => l(e));

  let pending = '';
  let current = '';
  let playing = false;
  let busy = false;
  let volumeKnown = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const query = (params: Record<string, string | number>) => {
    const d = device();
    const q = new URLSearchParams({
      ...(d ? { device_id: d } : {}),
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    });
    return q.size ? `?${q}` : '';
  };
  const quietly = (p: Promise<unknown>) =>
    p.catch((e: unknown) => emit({ type: 'error', message: (e as Error).message }));

  async function poll() {
    if (!playing || !current || busy) return;
    busy = true;
    try {
      const s = await request<PlayerStateAnswer | undefined>('/me/player');
      if (!playing || !current) return;
      const uri = current;
      const duration = (s?.item?.duration_ms ?? 0) / 1000;
      const position = (s?.progress_ms ?? 0) / 1000;
      const other = !s?.item || s.item.uri !== uri;
      // Over: something else is playing now, or the track stopped at its start/end (the Web API has no "ended").
      const stopped = !!s && !s.is_playing && (position === 0 || (duration > 0 && position >= duration - 1.5));
      if (other || stopped) {
        current = '';
        playing = false;
        emit({ type: 'ended' });
      } else {
        emit({ type: 'time', position, duration });
      }
    } catch (e) {
      // A passing failure (network, rate limit) must not end the song; a lost login or missing Premium should show.
      emit({ type: 'error', message: (e as Error).message });
    } finally {
      busy = false;
    }
  }

  const ensureTimer = () => {
    timer ??= setInterval(() => void poll(), deps.pollMs ?? 2000);
  };

  return {
    load(uri) {
      pending = uri;
    },
    async play() {
      if (pending) {
        const uri = pending;
        pending = '';
        current = uri;
        try {
          await request<void>(`/me/player/play${query({})}`, { method: 'PUT', body: { uris: [uri] } });
        } catch (e) {
          current = '';
          throw e;
        }
      } else {
        await request<void>(`/me/player/play${query({})}`, { method: 'PUT' });
      }
      playing = true;
      ensureTimer();
    },
    pause() {
      playing = false;
      void quietly(request<void>(`/me/player/pause${query({})}`, { method: 'PUT' }));
    },
    seek(seconds) {
      void quietly(
        request<void>(`/me/player/seek${query({ position_ms: Math.round(seconds * 1000) })}`, { method: 'PUT' }),
      );
    },
    setVolume(v) {
      // The player sets its own volume once when the backend is created; that must not change the device's volume.
      if (!volumeKnown) {
        volumeKnown = true;
        return;
      }
      // Some devices (phones' own volume, speakers) refuse remote volume; that is not worth an error.
      void request<void>(`/me/player/volume${query({ volume_percent: Math.round(v * 100) })}`, { method: 'PUT' }).catch(
        () => undefined,
      );
    },
    on(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
        if (!listeners.size) {
          clearInterval(timer);
          timer = undefined;
        }
      };
    },
  };
}
