import { useSyncExternalStore } from 'react';
import { createHtmlAudioBackend } from './engine';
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
  /** Whether the playback bar across the window is shown. */
  barOpen: boolean;
  error?: string;
}

const initial: PlayerState = {
  queue: [],
  index: -1,
  playing: false,
  position: 0,
  duration: 0,
  volume: 0.8,
  repeat: 'off',
  barOpen: false,
};

/**
 * The player: one queue, one audio backend, a tiny observable store (no dependencies). The backend is created on first
 * use, so importing the module costs nothing; tests inject a fake with `createPlayer(backend)`.
 */
export function createPlayer(makeBackend: () => AudioBackend = createHtmlAudioBackend) {
  let state = initial;
  let backend: AudioBackend | undefined;
  const listeners = new Set<() => void>();
  const set = (patch: Partial<PlayerState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  const audio = () => {
    if (!backend) {
      backend = makeBackend();
      backend.setVolume(state.volume);
      backend.on((e) => {
        if (e.type === 'time') set({ position: e.position, duration: e.duration });
        else if (e.type === 'error') set({ playing: false, error: e.message });
        else player.next(true);
      });
    }
    return backend;
  };

  async function start(index: number) {
    const track = state.queue[index];
    if (!track?.url) return;
    set({ index, position: 0, duration: track.duration ?? 0, error: undefined, barOpen: true });
    const b = audio();
    b.load(track.url);
    try {
      await b.play();
      set({ playing: true });
    } catch {
      set({ playing: false, error: 'Playback was blocked or failed.' });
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
    /** Appends tracks; starts the first one when nothing is loaded. */
    enqueue(tracks: Track[]) {
      const empty = state.index < 0;
      set({ queue: [...state.queue, ...tracks] });
      if (empty && tracks.length) void start(0);
    },
    toggle() {
      if (state.index < 0) return;
      if (state.playing) {
        audio().pause();
        set({ playing: false });
      } else {
        void audio()
          .play()
          .then(() => set({ playing: true }));
      }
    },
    /** `auto` is a track that ended on its own: it honours repeat. */
    next(auto = false) {
      const { index, queue, repeat } = state;
      if (auto && repeat === 'one') return void start(index);
      if (index + 1 < queue.length) return void start(index + 1);
      if (repeat === 'all' && queue.length) return void start(0);
      audio().pause();
      set({ playing: false, position: 0 });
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
      audio().setVolume(v);
      set({ volume: v });
    },
    cycleRepeat() {
      set({ repeat: state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off' });
    },
    setBarOpen(barOpen: boolean) {
      set({ barOpen });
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
