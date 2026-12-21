import type { AudioBackend, BackendEvent } from './types';

/** The real audio output: one `<audio>` element. */
export function createHtmlAudioBackend(): AudioBackend {
  const audio = new Audio();
  audio.preload = 'auto';
  const listeners = new Set<(e: BackendEvent) => void>();
  const emit = (e: BackendEvent) => listeners.forEach((l) => l(e));
  const time = () => emit({ type: 'time', position: audio.currentTime, duration: audio.duration || 0 });
  audio.addEventListener('timeupdate', time);
  audio.addEventListener('loadedmetadata', time);
  audio.addEventListener('ended', () => emit({ type: 'ended' }));
  audio.addEventListener('error', () => emit({ type: 'error', message: 'This file could not be played.' }));
  return {
    load: (url) => {
      audio.src = url;
    },
    play: () =>
      audio.play().catch(() => {
        throw new Error('Playback was blocked or failed.');
      }),
    pause: () => audio.pause(),
    seek: (s) => {
      audio.currentTime = s;
    },
    setVolume: (v) => {
      audio.volume = v;
    },
    on: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
