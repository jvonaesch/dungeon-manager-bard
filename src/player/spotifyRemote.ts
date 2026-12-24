import { SpotifyError, spotifyRequest } from '../providers/spotify';
import { openSpotify } from '../ui/openSpotify';
import { trackFromApi } from '../providers/spotifyLibrary';
import type { AudioBackend, BackendEvent, Track } from './types';

const DEVICE_KEY = 'bard.spotify.device';

/** How long after a play command a different or stopped state is not taken as the end of the song, in milliseconds. */
const SETTLE_MS = 6000;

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
  item?: { uri: string; duration_ms: number; name?: string; linked_from?: { uri?: string } } | null;
  device?: { id: string | null; name: string };
}

/** What plays on the user's Spotify device right now: the track, the position (seconds) and whether it is playing. */
export interface RemoteNow {
  track: Track;
  position: number;
  playing: boolean;
  /** The songs Spotify plays next (its queue: what the user queued, then the rest of its list), in order. */
  upcoming: Track[];
}

/**
 * Asks Spotify what is playing (or paused) on the device Bard controls (`GET /me/player`), so Bard can show it before
 * the user starts anything here. Null when nothing is loaded, it is not a song (an episode), or the chosen playback
 * device is another one than the one that plays.
 */
export async function remoteNow(
  request: typeof spotifyRequest = spotifyRequest,
  chosen: string = chosenDevice(),
): Promise<RemoteNow | null> {
  const s = await request<(PlayerStateAnswer & { item?: unknown }) | undefined>('/me/player');
  if (!s?.item) return null;
  if (chosen && s.device?.id && s.device.id !== chosen) return null;
  const track = trackFromApi(s.item as Parameters<typeof trackFromApi>[0]);
  if (!track) return null;
  let upcoming: Track[];
  try {
    // `GET /me/player/queue`; a failure here (or a missing right) only leaves Next up empty.
    const q = await request<{ queue?: unknown[] } | undefined>('/me/player/queue');
    upcoming = (q?.queue ?? []).flatMap((i) => trackFromApi(i as Parameters<typeof trackFromApi>[0]) ?? []);
  } catch {
    upcoming = [];
  }
  return { track, position: (s.progress_ms ?? 0) / 1000, playing: s.is_playing, upcoming };
}

export interface RemoteDeps {
  request?: typeof spotifyRequest;
  device?: () => string;
  /** How often the player state is asked from Spotify while playing, in milliseconds (the position in between is counted locally). */
  pollMs?: number;
  /** How often the position is reported to the player, in milliseconds. */
  tickMs?: number;
  /** Opens the Spotify app when no device is found (default: the `spotify:` link). */
  launch?: () => void;
  /** How long to wait for Spotify to show up as a device after opening it, and how often to look, in milliseconds. */
  launchWaitMs?: number;
  launchEveryMs?: number;
  /** How long after a play command the state is not taken as the end of the song (default 6000), in milliseconds. */
  settleMs?: number;
  /** A changed run waits for the end of the song when more than this many seconds are left (default 3), and is sent this many seconds before the end (default 1.2). */
  waitUnderS?: number;
  endBeforeS?: number;
  /** How long after a resent run the position is set again, in milliseconds. */
  resumeMs?: number;
  /** Seek and volume changes are sent once the slider has rested this long, in milliseconds. */
  debounceMs?: number;
}

/**
 * Plays Spotify tracks by controlling one of the user's Spotify devices (their phone or computer app, a speaker) through
 * the Web API: no sound is produced in Bard, so it works where the Web Playback SDK cannot (desktop and Android apps).
 * Needs Premium. A track is started with `PUT /me/player/play`. To keep the request volume low (Spotify's quota is
 * shared by all of the developer's apps) the state (`GET /me/player`) is asked only every few seconds and once when
 * the track should be over; the position in between is counted locally. A track that is no longer the current one, or
 * that stopped at its end, counts as ended. Seek and volume are sent when the slider rests, not on every step. Each
 * track is played on its own, so the queue and repeat stay with the player store.
 */
export function createSpotifyRemoteBackend(deps: RemoteDeps = {}): AudioBackend {
  const request = deps.request ?? spotifyRequest;
  const device = deps.device ?? (() => chosenDevice());
  const pollMs = deps.pollMs ?? 5000;
  const debounceMs = deps.debounceMs ?? 300;
  const listeners = new Set<(e: BackendEvent) => void>();
  const emit = (e: BackendEvent) => listeners.forEach((l) => l(e));

  let pending = '';
  /** The songs the device plays after each other (the first is the current one when it starts); empty: one song. */
  let run: string[] = [];
  /**
   * The queue changed while a song plays: the new run (starting with the current song) waits until the song is almost
   * over, so it is sent between songs and the song does not stutter. Null: nothing waits.
   */
  let nextRun: string[] | null = null;
  /** When the last command that starts a song was sent: the device needs a moment to follow, see `SETTLE_MS`. */
  let commandAt = 0;
  /** The songs that played just before that command(s): a device that is still switching shows one of them for a moment. */
  const recent = new Set<string>();
  /** Polls in a row that said the song is over (it must be said twice before Bard believes it). */
  let overPolls = 0;
  /** The run was replaced while paused: the next play sends it again, from the saved position. */
  let resend = false;
  let current = '';
  let playing = false;
  let busy = false;
  let volumeKnown = false;
  let rateLimited = 0;
  let holdUntil = 0;
  let lastPoll = 0;
  /** The last known position (seconds) and when it was read, for counting on locally; `baseAt` 0 means unknown. */
  let basePos = 0;
  let baseAt = 0;
  let duration = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const waiting = new Map<string, ReturnType<typeof setTimeout>>();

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
  /** Runs `fn` once `key` has been quiet for the debounce time (a later call replaces an earlier one). */
  const later = (key: string, fn: () => void) => {
    clearTimeout(waiting.get(key));
    waiting.set(
      key,
      setTimeout(() => {
        waiting.delete(key);
        fn();
      }, debounceMs),
    );
  };

  /**
   * `PUT /me/player/play`. When Spotify is not open anywhere (no active device, or the chosen one is gone) the app is
   * opened, and once it shows up as a device the command is sent to it. A page that is not in front may wait
   * longer than the limit; then the original error is shown.
   */
  async function putPlay(body?: unknown) {
    commandAt = Date.now();
    // Every song just sent may show up in the device's state while it switches: not a reason to act on it.
    for (const u of (body as { uris?: string[] } | undefined)?.uris ?? []) recent.add(u);
    const send = (deviceId?: string) =>
      request<void>(`/me/player/play${deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : query({})}`, {
        method: 'PUT',
        ...(body === undefined ? {} : { body }),
      });
    try {
      return await send();
    } catch (e) {
      if (!(e instanceof SpotifyError) || e.status !== 404) throw e;
      (deps.launch ?? openSpotify)();
      const until = Date.now() + (deps.launchWaitMs ?? 20000);
      while (Date.now() < until) {
        await new Promise((r) => setTimeout(r, deps.launchEveryMs ?? 1500));
        const found = await listDevices(request).catch(() => []);
        const chosen = device();
        const target = found.find((d) => d.id === chosen) ?? found.find((d) => d.active) ?? found[0];
        if (target) return await send(target.id);
      }
      throw e;
    }
  }

  const stopPolling = () => {
    clearInterval(timer);
    timer = undefined;
  };

  /** Sends the waiting run now: the device moves on to its first song after the current one, or the list is over. */
  async function flushRun(from?: { uri: string; position: number }) {
    const urls = nextRun;
    nextRun = null;
    if (!urls) return;
    // The device already moved on (Bard was in the background): carry on from the song it plays, without going back.
    const at = from ? urls.indexOf(from.uri, 1) : -1;
    if (at < 0 && urls.length < 2) {
      // Nothing is to follow here: Bard decides (stop, or repeat the song). The device must not play its old next song.
      current = '';
      playing = false;
      emit({ type: 'ended' });
      return;
    }
    run = urls.slice(at > 0 ? at : 1);
    if (current) recent.add(current);
    current = run[0];
    basePos = at > 0 && from ? from.position : 0;
    baseAt = Date.now();
    duration = 0;
    holdUntil = Date.now() + 2000;
    lastPoll = Date.now();
    overPolls = 0;
    emit({ type: 'advanced', url: current });
    await quietly(putPlay({ uris: run, ...(at > 0 && from ? { position_ms: Math.round(from.position * 1000) } : {}) }));
  }

  async function poll() {
    if (!playing || !current || busy || Date.now() < holdUntil) return;
    busy = true;
    lastPoll = Date.now();
    try {
      const s = await request<PlayerStateAnswer | undefined>('/me/player');
      if (!playing || !current) return;
      // A song relinked for the user's market has another URI than the one sent: `linked_from` names the original.
      const itemUri = s?.item ? (s.item.linked_from?.uri ?? s.item.uri) : '';
      const settling = Date.now() - commandAt < (deps.settleMs ?? SETTLE_MS);
      if (!settling) recent.clear();
      // Still showing a song from before the last command(s), e.g. after skipping back twice quickly: the device is
      // switching. It must not be taken for the device moving on by itself to that song (it is in the run again).
      if (settling && itemUri !== current && recent.has(itemUri)) return;
      duration = (s?.item?.duration_ms ?? 0) / 1000;
      const position = (s?.progress_ms ?? 0) / 1000;
      // The device went on by itself before the waiting run was sent: send it now instead of following the old one.
      if (nextRun && s?.item && itemUri !== current) {
        await flushRun({ uri: itemUri, position });
        return;
      }
      // The device may have gone on to the next song of the run by itself.
      if (s?.item && itemUri !== current) {
        const at = run.indexOf(current);
        if (at >= 0 && run.indexOf(itemUri, at + 1) > at) {
          current = itemUri;
          emit({ type: 'advanced', url: current });
        }
      }
      const other = !s?.item || itemUri !== current;
      // Over: something else is playing now, or the track stopped at its start/end (the Web API has no "ended").
      const stopped = !!s && !s.is_playing && (position === 0 || (duration > 0 && position >= duration - 1.5));
      rateLimited = 0;
      // Only the old song or a start state is the device still switching; any other song, or a real end, counts at once.
      const switching = recent.has(itemUri) || (!!s && !s.is_playing && position === 0);
      if ((other || stopped) && switching && settling) {
        // A device that is still switching to the song just sent shows the old state for a moment: not the end.
        return;
      }
      if ((other || stopped) && ++overPolls < 2) {
        // One odd answer (a switch in progress, a stale state) must not skip a song: ask again soon.
        lastPoll = Date.now() - (pollMs - Math.min(1500, pollMs));
        return;
      }
      if (other || stopped) {
        overPolls = 0;
        // Something that is not in the run plays while the run is still going (the song was changed in the Spotify
        // app, or Bard was in the background and the device went on): it is not Bard's to interfere with.
        const at = run.indexOf(current);
        if (other && s?.item && s.is_playing && run.length > 1 && at >= 0 && at < run.length - 1) {
          current = itemUri;
          run = [];
          nextRun = null;
          basePos = position;
          baseAt = Date.now();
          emit({ type: 'external', url: itemUri });
          return;
        }
        // The list is over and the device plays something else (Spotify's own recommendations): let the player decide.
        const song = other && s?.item && s.is_playing ? itemUri : '';
        current = '';
        playing = false;
        nextRun = null;
        emit(song ? { type: 'external', url: song, ended: true } : { type: 'ended' });
      } else {
        overPolls = 0;
        basePos = position;
        baseAt = Date.now();
        emit({ type: 'time', position, duration });
      }
    } catch (e) {
      const status = e instanceof SpotifyError ? e.status : 0;
      if (status === 429 && (e as SpotifyError).reason !== 'QUOTA_EXCEEDED' && ++rateLimited <= 3) {
        // Rate limited (the request helper already retried): wait the time Spotify names, a few times at most.
        holdUntil = Date.now() + Math.max((e as SpotifyError).retryAfter ?? 0, 5) * 1000;
      } else if (status === 429 || status === 401 || status === 403) {
        // Quota used up (never retried), a lost login or missing rights: asking again would not help.
        stopPolling();
        emit({ type: 'error', message: (e as Error).message });
      } else {
        // A passing failure (network, 5xx) must not end the song.
        emit({ type: 'error', message: (e as Error).message });
      }
    } finally {
      busy = false;
    }
  }

  function tick() {
    if (!playing || !current) return;
    const now = Date.now();
    const position = baseAt ? basePos + (now - baseAt) / 1000 : 0;
    const over = baseAt > 0 && duration > 0 && position >= duration;
    if (nextRun && baseAt > 0 && duration > 0 && position >= duration - (deps.endBeforeS ?? 1.2)) {
      void flushRun();
      return;
    }
    if (now - lastPoll >= pollMs || !baseAt || (over && now - lastPoll >= 1500)) {
      void poll();
    } else if (!over) {
      emit({ type: 'time', position, duration });
    }
  }

  const ensureTimer = () => {
    rateLimited = 0;
    holdUntil = 0;
    timer ??= setInterval(tick, deps.tickMs ?? 1000);
  };

  return {
    load(uri) {
      pending = uri;
      nextRun = null;
      resend = false;
      run = [];
    },
    loadRun(urls) {
      pending = urls[0];
      nextRun = null;
      resend = false;
      run = urls;
    },
    reloadRun(urls, position) {
      // Only a run that is loaded can change; the device keeps playing the current song until it is sent again.
      if (!current || urls[0] !== current) return;
      // While a song plays the new run waits for the end of the song (see `nextRun`).
      if (playing && baseAt > 0 && duration > 0 && duration - position > (deps.waitUnderS ?? 3)) {
        nextRun = urls;
        return;
      }
      nextRun = null;
      run = urls;
      basePos = position;
      baseAt = Date.now();
      if (playing) {
        void quietly(putPlay({ uris: urls, offset: { position: 0 }, position_ms: Math.round(position * 1000) }));
        holdUntil = Date.now() + 2000;
        // Some devices start the song over when they get the run again: set the position once more when it plays.
        if (position > 2) {
          clearTimeout(waiting.get('resume'));
          waiting.set(
            'resume',
            setTimeout(() => {
              waiting.delete('resume');
              if (!playing || current !== urls[0]) return;
              const at = basePos + (Date.now() - baseAt) / 1000;
              void quietly(
                request<void>(`/me/player/seek${query({ position_ms: Math.round(at * 1000) })}`, { method: 'PUT' }),
              );
            }, deps.resumeMs ?? 1200),
          );
        }
      } else resend = true;
    },
    async play() {
      if (pending) {
        const uri = pending;
        pending = '';
        if (current) recent.add(current);
        current = uri;
        basePos = 0;
        baseAt = 0;
        duration = 0;
        try {
          await putPlay({ uris: run.length > 1 && run[0] === uri ? run : [uri] });
        } catch (e) {
          current = '';
          throw e;
        }
      } else if (resend) {
        resend = false;
        const position = baseAt ? basePos : 0;
        await putPlay({ uris: run, offset: { position: 0 }, position_ms: Math.round(position * 1000) });
        baseAt = Date.now();
      } else {
        await putPlay();
        baseAt = 0; // the position is read again at the next tick
      }
      playing = true;
      lastPoll = Date.now();
      ensureTimer();
    },
    async playContext(contextUri) {
      current = '';
      playing = false;
      run = [];
      nextRun = null;
      stopPolling();
      await putPlay({ context_uri: contextUri });
    },
    release() {
      // Bard lets go of the device: the music goes on there, Bard no longer controls or watches it.
      current = '';
      playing = false;
      run = [];
      nextRun = null;
      resend = false;
      stopPolling();
    },
    attach(uri, position, length, isPlaying, following = []) {
      pending = '';
      nextRun = null;
      run = following.length ? [uri, ...following] : [];
      resend = false;
      current = uri;
      basePos = position;
      baseAt = Date.now();
      duration = length;
      playing = isPlaying;
      lastPoll = Date.now();
      if (isPlaying) ensureTimer();
    },
    pause() {
      if (playing && baseAt) {
        basePos += (Date.now() - baseAt) / 1000;
        baseAt = Date.now();
      }
      playing = false;
      if (nextRun) {
        // A paused song has no end to wait for: the waiting run is sent when it resumes, from where it stopped.
        run = nextRun;
        nextRun = null;
        resend = true;
      }
      void quietly(request<void>(`/me/player/pause${query({})}`, { method: 'PUT' }));
    },
    seek(seconds) {
      basePos = seconds;
      baseAt = Date.now();
      later('seek', () => {
        void quietly(
          request<void>(`/me/player/seek${query({ position_ms: Math.round(seconds * 1000) })}`, { method: 'PUT' }),
        );
      });
    },
    setVolume(v) {
      // The player sets its own volume once when the backend is created; that must not change the device's volume.
      if (!volumeKnown) {
        volumeKnown = true;
        return;
      }
      // Some devices (phones' own volume, speakers) refuse remote volume; that is not worth an error.
      later('volume', () => {
        void request<void>(`/me/player/volume${query({ volume_percent: Math.round(v * 100) })}`, {
          method: 'PUT',
        }).catch(() => undefined);
      });
    },
    on(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
        if (!listeners.size) stopPolling();
      };
    },
  };
}
