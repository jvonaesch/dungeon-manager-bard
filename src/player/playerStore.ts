import { useSyncExternalStore } from 'react';
import { createHtmlAudioBackend } from './engine';
import { createSpotifyRemoteBackend } from './spotifyRemote';
import { createSpotifyBackend } from './spotifyBackend';
import { adoptRemotePlayback } from './adoptRemote';
import { sdkPlayerActive } from './spotifyMode';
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
  /** Shuffle: the songs still to come from the list ("Next up") play in random order. On unless switched off (remembered). */
  shuffle: boolean;
  /** The setting: whether the playback bar may show at all (it shows while a track is loaded). */
  barEnabled: boolean;
  /** The setting: the play button of a playlist or album plays it after the current song (see `continueWith`). */
  playAfterCurrent: boolean;
  /** The setting: when the list is over, Spotify goes on with its own recommendations (remote control only). */
  autoplay: boolean;
  error?: string;
}

const SETTINGS_KEY = 'bard.settings';

interface Settings {
  barEnabled: boolean;
  playAfterCurrent: boolean;
  shuffle: boolean;
  autoplay: boolean;
}

function loadSettings(store: Pick<Storage, 'getItem'>): Settings {
  try {
    const saved = JSON.parse(store.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
    return {
      barEnabled: saved.barEnabled !== false,
      playAfterCurrent: saved.playAfterCurrent === true,
      shuffle: saved.shuffle !== false,
      autoplay: saved.autoplay !== false,
    };
  } catch {
    return { barEnabled: true, playAfterCurrent: false, shuffle: true, autoplay: true };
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
    ? sdkPlayerActive()
      ? createSpotifyBackend()
      : createSpotifyRemoteBackend()
    : createHtmlAudioBackend();

/** A shuffled copy (Fisher-Yates). */
function shuffled<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const initial: PlayerState = {
  queue: [],
  index: -1,
  playing: false,
  position: 0,
  duration: 0,
  volume: 0.8,
  repeat: 'off',
  shuffle: true,
  barEnabled: true,
  playAfterCurrent: false,
  autoplay: true,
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
  let state: PlayerState = { ...initial, ...loadSettings(settings) };
  const saveSettings = (patch: Partial<Settings>) => {
    try {
      const { barEnabled, playAfterCurrent, shuffle, autoplay } = { ...state, ...patch };
      settings.setItem(SETTINGS_KEY, JSON.stringify({ barEnabled, playAfterCurrent, shuffle, autoplay }));
    } catch {
      // Storage may be unavailable; the setting then lasts for this session only.
    }
  };
  const backends = new Map<string, AudioBackend>();
  let active = 'local';
  /** The order the list had before it was shuffled, to put the songs still to come back when shuffle goes off. */
  let original: Map<Track, number> | null = null;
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
        else if (e.type === 'advanced') {
          // The device went on to the next song of its run: follow it (a song the user queued stops being "queued").
          const at = state.queue.findIndex((t, i) => i > state.index && t.url === e.url);
          if (at < 0) return;
          const track = state.queue[at];
          const queue = track.queued
            ? state.queue.map((t, i) => (i === at ? { ...t, queued: false } : t))
            : state.queue;
          sentRun = sentRun.slice(Math.max(0, sentRun.indexOf(e.url)));
          set({ queue, index: at, position: 0, duration: track.duration ?? 0, error: undefined });
        } else if (e.type === 'external') {
          // The list ran out and Spotify went on by itself: with the setting off (or a repeat) Bard ends as usual.
          if (e.ended && (!state.autoplay || state.repeat !== 'off')) return void player.next(true);
          // The device plays something else than Bard expected in the middle of the run: follow it when it is a song of
          // the queue, otherwise let go (the bar goes away and the music goes on; it is shown again when Bard looks).
          const at = state.queue.findIndex((t) => t.url === e.url);
          if (at < 0) {
            backend?.release?.();
            set({ playing: false, position: 0, index: -1 });
            // Show what Spotify plays now (its recommendation) as the current song.
            if (e.ended) void adoptRemotePlayback(player, true);
            return;
          }
          const track = state.queue[at];
          const queue = track.queued
            ? state.queue.map((t, i) => (i === at ? { ...t, queued: false } : t))
            : state.queue;
          const following = runFrom(at).slice(1);
          sentRun = following.length ? [e.url, ...following] : [];
          backend?.attach?.(e.url, 0, track.duration ?? 0, true, following);
          set({ queue, index: at, position: 0, duration: track.duration ?? 0, playing: true, error: undefined });
        } else player.next(true);
      });
    }
    return backend;
  };

  /**
   * The songs from `index` on that the device can play in its own order: the following songs of the same provider
   * (a local file ends the run: Bard steps in there). Repeating one song or an end that must loop is Bard's job, so
   * those play one by one.
   */
  function runFrom(index: number): string[] {
    const first = state.queue[index];
    if (!first?.url || !backends.get(first.provider)?.loadRun || state.repeat === 'one') return [];
    const urls: string[] = [];
    for (const t of state.queue.slice(index)) {
      if (t.provider !== first.provider || !t.url) break;
      urls.push(t.url);
    }
    return urls;
  }
  /** The run the device was last given (to know when it must be replaced). */
  let sentRun: string[] = [];
  /** The upcoming songs changed: tells the device to play the new run after the current song. */
  function refreshRun() {
    const track = state.queue[state.index];
    if (!track?.url || track.provider !== active) return;
    const b = backends.get(track.provider);
    if (!b?.reloadRun) return;
    const run = runFrom(state.index);
    if (run.join('\n') === sentRun.join('\n')) return;
    sentRun = run;
    b.reloadRun(run.length > 1 ? run : [track.url], state.position);
  }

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
    const run = runFrom(index);
    sentRun = run;
    if (run.length > 1 && b.loadRun) b.loadRun(run);
    else b.load(track.url);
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
    /** Replaces the queue and starts at `index`; without one, at the first song, or at a random one while shuffle is on. */
    playQueue(queue: Track[], index?: number) {
      index ??= state.shuffle ? Math.floor(Math.random() * queue.length) : 0;
      if (state.shuffle && queue[index]) {
        // The chosen song first, then the rest of the list in random order.
        original = new Map(queue.map((t, i) => [t, i]));
        set({ queue: [queue[index], ...shuffled(queue.filter((_, i) => i !== index))] });
        return start(0);
      }
      original = null;
      set({ queue });
      return start(index);
    },
    /**
     * Shows a song that already plays (or is paused) on the user's Spotify device, without starting anything: it
     * becomes the current song of an empty player. Does nothing when something is loaded here already.
     */
    adopt(track: Track, position: number, playing: boolean, upcoming: Track[] = []) {
      if (state.index >= 0 || !track.url) return;
      if (track.provider !== active) {
        backends.get(active)?.pause();
        active = track.provider;
      }
      const b = audio();
      if (!b.attach) return;
      original = null;
      const next = upcoming.filter((t) => t.url && t.provider === track.provider).map((t) => ({ ...t, queued: false }));
      sentRun = next.length ? [track.url, ...next.map((t) => t.url as string)] : [];
      b.attach(track.url, position, track.duration ?? 0, playing, sentRun.slice(1));
      set({ queue: [track, ...next], index: 0, playing, position, duration: track.duration ?? 0, error: undefined });
    },
    /**
     * Shows Spotify's own upcoming songs as "Next up" when the song that plays is the one Spotify plays and nothing
     * is to come here (the music was started in another app, or its list ran out). Does nothing otherwise.
     */
    adoptUpcoming(current: Track, position: number, playing: boolean, upcoming: Track[]) {
      const { queue, index } = state;
      if (index < 0 || queue[index]?.url !== current.url || index + 1 < queue.length) return;
      const next = upcoming
        .filter((t) => t.url && t.provider === current.provider)
        .map((t) => ({ ...t, queued: false }));
      if (!next.length || !current.url) return;
      const b = backends.get(current.provider);
      if (!b?.attach || current.provider !== active) return;
      sentRun = [current.url, ...next.map((t) => t.url as string)];
      b.attach(current.url, position, current.duration ?? 0, playing, sentRun.slice(1));
      set({ queue: [...queue, ...next] });
    },
    /**
     * Adds tracks to the queue: they play after the current song and the songs queued before them, ahead of "Next up".
     * With `next` they go to the top of the queue instead: right after the current song, before the songs queued
     * earlier. With nothing loaded they are added at the end and the first one starts.
     */
    enqueue(tracks: Track[], next = false) {
      if (!tracks.length) return;
      const added = tracks.map((t) => ({ ...t, queued: true }));
      const { queue, index } = state;
      if (index < 0) {
        set({ queue: [...queue, ...added] });
        void start(queue.length);
        return;
      }
      const o = index + 1;
      const queued = next ? 0 : queue.slice(o).filter((t) => t.queued).length;
      set({ queue: [...queue.slice(0, o + queued), ...added, ...queue.slice(o + queued)] });
      refreshRun();
    },
    /**
     * Makes `tracks` the rest of the list ("Next up") after the song that plays now, which keeps playing: the songs
     * queued with Add to queue stay in front of them, the old rest of the list goes. With shuffle on they are shuffled.
     * With nothing loaded this is the same as playing them.
     */
    continueWith(tracks: Track[]) {
      if (!tracks.length) return;
      const { queue, index } = state;
      if (index < 0) return player.playQueue(tracks);
      const head = queue.slice(0, index + 1);
      const queued = queue.slice(index + 1).filter((t) => t.queued);
      const fresh = tracks.map((t) => ({ ...t, queued: false }));
      if (state.shuffle) original = new Map(fresh.map((t, i) => [t, i]));
      else original = null;
      set({ queue: [...head, ...queued, ...(state.shuffle ? shuffled(fresh) : fresh)] });
      refreshRun();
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
      // The end of the queue (it ran out, or the user skipped past it). Spotify is asked to go on (an artist's music, then its own Autoplay): the player then
      // shows what plays. If that fails, or the setting is off, it stops and the bar goes away.
      const last = queue[index];
      const b = backends.get(active);
      if (state.autoplay && repeat === 'off' && last?.artistId && b?.playContext) {
        set({ playing: false, position: 0, index: -1 });
        b.playContext(`spotify:artist:${last.artistId}`).then(
          () => void setTimeout(() => void adoptRemotePlayback(player, true), 1500),
          () => undefined,
        );
        return;
      }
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
    /** The song before this one again (a swipe back), or this one from the start when it is the first. */
    previousTrack() {
      if (state.index <= 0) return player.seek(0);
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
      refreshRun();
    },
    /**
     * Turns shuffle on or off. On: the songs still to come from the list ("Next up"; the user's own queue keeps its
     * order and plays first) are put in random order. Off: they go back to the order the list had.
     */
    setShuffle(on: boolean) {
      if (on === state.shuffle) return;
      const { queue, index } = state;
      const head = queue.slice(0, index + 1);
      const upcoming = queue.slice(index + 1);
      const queued = upcoming.filter((t) => t.queued);
      const rest = upcoming.filter((t) => !t.queued);
      if (on) {
        original = new Map(queue.map((t, i) => [t, i]));
        saveSettings({ shuffle: true });
        set({ shuffle: true, queue: [...head, ...queued, ...shuffled(rest)] });
        refreshRun();
      } else {
        const before = original;
        original = null;
        const order = (t: Track) => before?.get(t) ?? Number.MAX_SAFE_INTEGER;
        saveSettings({ shuffle: false });
        set({ shuffle: false, queue: [...head, ...queued, ...[...rest].sort((a, b) => order(a) - order(b))] });
        refreshRun();
      }
    },
    toggleShuffle() {
      player.setShuffle(!state.shuffle);
    },
    /** The setting that switches the playback bar on or off; it is remembered. */
    setBarEnabled(barEnabled: boolean) {
      saveSettings({ barEnabled });
      set({ barEnabled });
    },
    /** The setting that makes the play button of a playlist or album play it after the current song; remembered. */
    setAutoplay(autoplay: boolean) {
      saveSettings({ autoplay });
      set({ autoplay });
    },
    setPlayAfterCurrent(playAfterCurrent: boolean) {
      saveSettings({ playAfterCurrent });
      set({ playAfterCurrent });
    },
    /** What the play button of a playlist or album does: replaces what plays, or with the setting continues after it. */
    playList(tracks: Track[]) {
      return state.playAfterCurrent ? player.continueWith(tracks) : player.playQueue(tracks);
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
      refreshRun();
    },
    /** Puts a new song (dragged in from a playlist) into "Your queue" or "Next up" at a position of that list. */
    insert(track: Track, list: 'queue' | 'next', pos: number) {
      const before = state.queue.length;
      player.enqueue([track]);
      // With nothing loaded the song starts instead of waiting in a list.
      if (state.queue.length === before + 1 && state.index + 1 < state.queue.length) {
        const at = state.queue.findLastIndex((t) => t.queued);
        if (at > state.index) player.moveTo(at, list, pos);
      }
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
      original = null;
      if (state.index >= 0) audio().pause();
      set({ queue: [], index: -1, playing: false, position: 0 });
    },
    removeAt(i: number) {
      if (i === state.index) return;
      set({ queue: state.queue.filter((_, k) => k !== i), index: i < state.index ? state.index - 1 : state.index });
      refreshRun();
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
