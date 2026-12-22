import { useSyncExternalStore } from 'react';
import { createHtmlAudioBackend } from './engine';
import { createSpotifyRemoteBackend } from './spotifyRemote';
import { createSpotifyBackend } from './spotifyBackend';
import { sdkPlayerAvailable } from './spotifyMode';
import type { AudioBackend, Track } from './types';

export type RepeatMode = 'off' | 'all' | 'one';

export interface PlayerState {
  queue: Track[];
  /** Index into `queue`, or -1 when nothing is loaded. */
  index: number;
  playing: boolean;
  position: number;
  duration: number;
  volume: number;
  repeat: RepeatMode;
  /** The setting: whether the playback bar may show at all (it shows while a track is loaded). */
  barEnabled: boolean;
  error?: string;
}

const SETTINGS_KEY = 'bard.settings';

function loadBarEnabled(store: Pick<Storage, 'getItem'>): boolean {
  try {
    return (JSON.parse(store.getItem(SETTINGS_KEY) ?? '{}') as { barEnabled?: boolean }).barEnabled !== false;
  } catch {
    return true;
  }
}

/** The bar shows while a track is loaded (playing or paused), unless it is switched off in the settings. */
export const barVisible = (s: PlayerState): boolean => s.barEnabled && s.index >= 0;

/**
 * The audio output of a provider: Spotify controls a Spotify device (the Web Playback SDK player only in the browser
 * build, where DRM works), everything else plays through an `<audio>` element.
 */
export const backendFor = (provider: string): AudioBackend =>
  provider === 'spotify'
    ? sdkPlayerAvailable()
      ? createSpotifyBackend()
      : createSpotifyRemoteBackend()
    : createHtmlAudioBackend();

const initial: PlayerState = {
  queue: [],
  index: -1,
  playing: false,
  position: 0,
  duration: 0,
  volume: 0.8,
  repeat: 'off',
  barEnabled: true,
};

/**
 * The player: one queue, an audio backend per provider (only the active one plays), a tiny observable store (no
 * dependencies). A backend is created on first use, so importing the module costs nothing; tests inject a fake with
 * `createPlayer(() => backend)`.
 */
export function createPlayer(
  makeBackend: (provider: string) => AudioBackend = backendFor,
  settings: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
) {
  let state: PlayerState = { ...initial, barEnabled: loadBarEnabled(settings) };
  const backends = new Map<string, AudioBackend>();
  let active = 'local';
  const listeners = new Set<() => void>();
  const set = (patch: Partial<PlayerState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  const audio = (provider = active) => {
    let backend = backends.get(provider);
    if (!backend) {
      backend = makeBackend(provider);
      backends.set(provider, backend);
      backend.setVolume(state.volume);
      backend.on((e) => {
        if (provider !== active) return;
        if (e.type === 'time') {
          // Sound that is progressing proves an earlier error (e.g. Spotify's token refresh hiccup) did not stop it.
          set({
            position: e.position,
            duration: e.duration,
            ...(state.error ? { error: undefined, playing: true } : {}),
          });
        } else if (e.type === 'error') set({ playing: false, error: e.message });
        else player.next(true);
      });
    }
    return backend;
  };

  async function start(index: number) {
    let track = state.queue[index];
    if (!track?.url) return;
    // A queued song stops being "queued" once it plays.
    const queue = track.queued
      ? state.queue.map((t, i) => (i === index ? (track = { ...t, queued: false }) : t))
      : state.queue;
    if (track.provider !== active) {
      backends.get(active)?.pause();
      active = track.provider;
    }
    set({ queue, index, position: 0, duration: track.duration ?? 0, error: undefined });
    const b = audio();
    b.load(track.url);
    try {
      await b.play();
      if (state.queue[state.index] === track) set({ playing: true });
    } catch (e) {
      set({ playing: false, error: (e as Error).message || 'Playback was blocked or failed.' });
    }
  }

  const player = {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    /** Replaces the queue and starts at `index`. */
    playQueue(queue: Track[], index = 0) {
      set({ queue });
      return start(index);
    },
    /**
     * Adds tracks to the queue: they play after the current song and the songs queued before them, ahead of "Next up".
     * With nothing loaded they are added at the end and the first one starts.
     */
    enqueue(tracks: Track[]) {
      if (!tracks.length) return;
      const added = tracks.map((t) => ({ ...t, queued: true }));
      const { queue, index } = state;
      if (index < 0) {
        set({ queue: [...queue, ...added] });
        void start(queue.length);
        return;
      }
      const o = index + 1;
      const queued = queue.slice(o).filter((t) => t.queued).length;
      set({ queue: [...queue.slice(0, o + queued), ...added, ...queue.slice(o + queued)] });
    },
    toggle() {
      if (state.index < 0) return;
      if (state.playing) {
        audio().pause();
        set({ playing: false });
      } else {
        audio()
          .play()
          .then(
            () => set({ playing: true }),
            (e: Error) => set({ error: e.message }),
          );
      }
    },
    /** `auto` is a track that ended on its own: it honours repeat. */
    next(auto = false) {
      const { index, queue, repeat } = state;
      if (auto && repeat === 'one') return void start(index);
      if (index + 1 < queue.length) return void start(index + 1);
      if (repeat === 'all' && queue.length) return void start(0);
      // The end of the queue: stopped, so the bar goes away.
      audio().pause();
      set({ playing: false, position: 0, index: -1 });
    },
    /** Stops playback; the queue stays, the bar goes away. */
    stop() {
      if (state.index < 0) return;
      audio().pause();
      set({ playing: false, position: 0, index: -1 });
    },
    previous() {
      // Like most players: within the first seconds go to the previous track, otherwise restart this one.
      if (state.position > 3 || state.index <= 0) return player.seek(0);
      void start(state.index - 1);
    },
    seek(seconds: number) {
      audio().seek(seconds);
      set({ position: seconds });
    },
    setVolume(volume: number) {
      const v = Math.min(1, Math.max(0, volume));
      backends.forEach((b) => b.setVolume(v));
      set({ volume: v });
    },
    cycleRepeat() {
      set({ repeat: state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off' });
    },
    /** The setting that switches the playback bar on or off; it is remembered. */
    setBarEnabled(barEnabled: boolean) {
      try {
        settings.setItem(SETTINGS_KEY, JSON.stringify({ barEnabled }));
      } catch {
        // Storage may be unavailable; the setting then lasts for this session only.
      }
      set({ barEnabled });
    },
    /**
     * Moves a song after the current one (at queue position `from`) to place `pos` of the Queue (`queue`: the songs the
     * user added) or of Next up (`next`: the rest of the list). It becomes a queued song or not accordingly, which
     * covers reordering inside one list and dragging between the two. `pos` is where it ends up in that list.
     */
    moveTo(from: number, list: 'queue' | 'next', pos: number) {
      const { queue, index } = state;
      const o = index + 1;
      if (from < o || from >= queue.length) return;
      const after = queue.slice(o);
      const item = after[from - o];
      const rest = after.filter((_, i) => i !== from - o);
      const queued = rest.filter((t) => t.queued);
      const next = rest.filter((t) => !t.queued);
      const target = list === 'queue' ? queued : next;
      target.splice(Math.max(0, Math.min(pos, target.length)), 0, { ...item, queued: list === 'queue' });
      set({ queue: [...queue.slice(0, o), ...queued, ...next] });
    },
    /** Removes every song of a provider from the queue (and stops when one of them plays): its account was disconnected. */
    dropProvider(provider: string) {
      const playing = state.queue[state.index]?.provider === provider;
      if (playing) audio().pause();
      const kept = state.queue.filter((t) => t.provider !== provider);
      const current = playing ? undefined : state.queue[state.index];
      set({
        queue: kept,
        index: current ? kept.indexOf(current) : -1,
        ...(playing ? { playing: false, position: 0 } : {}),
      });
    },
    /** Empties the queue (and stops). */
    clear() {
      if (state.index >= 0) audio().pause();
      set({ queue: [], index: -1, playing: false, position: 0 });
    },
    removeAt(i: number) {
      if (i === state.index) return;
      set({ queue: state.queue.filter((_, k) => k !== i), index: i < state.index ? state.index - 1 : state.index });
    },
  };
  return player;
}

export type Player = ReturnType<typeof createPlayer>;

/** The app-wide player. */
export const player = createPlayer();

export function usePlayer(p: Player = player): PlayerState {
  return useSyncExternalStore(p.subscribe, p.getState);
}
