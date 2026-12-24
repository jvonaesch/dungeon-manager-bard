/** One playable item, whichever provider it comes from. */
export interface Track {
  /** Unique inside the provider. */
  id: string;
  provider: string;
  title: string;
  artist?: string;
  /** Spotify's id of the (first) artist, to carry on with their music when the list is over. */
  artistId?: string;
  /** Seconds, when known. */
  duration?: number;
  album?: string;
  /** Small cover image URL, when the provider has one. */
  image?: string;
  /**
   * Added to the queue by the user (it plays before the rest of the list it came from, "Next up"). Cleared when the
   * song starts.
   */
  queued?: boolean;
  /** Marked explicit by Spotify (shown as a badge next to the artist). */
  explicit?: boolean;
  /** What the audio backend plays: a blob URL for local files, a `spotify:track:…` URI for Spotify. */
  url?: string;
}

export type ProviderAuth = 'none' | 'signed-out' | 'signed-in';

/**
 * A source of music. Local files and Spotify implement it; the player and the UI only know this interface.
 */
export interface MusicProvider {
  id: string;
  name: string;
  /** `none` for sources that need no account (local files). */
  auth: () => ProviderAuth;
  /** Whether tracks of this provider can be played in the app yet. */
  playable: boolean;
  /** A short note for the UI, e.g. why the provider is not playable yet. */
  note?: string;
}

/** What the player needs from an audio output (an `<audio>` element in the app, a fake in the tests). */
export interface AudioBackend {
  load(url: string): void;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  setVolume(volume: number): void;
  /**
   * Hands the device a run of songs to play in its own order after this one (remote control only): `urls[0]` is the
   * current song (as with `load`), the rest follow without Bard starting each. The backend reports each step as an
   * `advanced` event. `reload` replaces the run while a song is loaded (the list changed), keeping the position.
   */
  loadRun?(urls: string[]): void;
  reloadRun?(urls: string[], position: number): void;
  /** Starts a Spotify context (an artist, ...) on the device; Spotify goes on by itself after it (remote control only). */
  playContext?(contextUri: string): Promise<void>;
  /** Lets go of the device without stopping it (remote control only). */
  release?(): void;
  /** Takes over a track that already plays (or is paused) on the device, without starting anything (remote control only). */
  attach?(url: string, position: number, duration: number, playing: boolean, following?: string[]): void;
  /** Subscribes to the backend's events; returns the unsubscribe function. */
  on(listener: (event: BackendEvent) => void): () => void;
}

export type BackendEvent =
  | { type: 'time'; position: number; duration: number }
  | { type: 'ended' }
  /** The device went on to the next song of the run by itself (its `url`). */
  | { type: 'advanced'; url: string }
  /** Another song than expected plays in the middle of the run (changed on the device, or it went on while Bard was in the background). */
  | { type: 'external'; url: string; ended?: boolean }
  | { type: 'error'; message: string };
