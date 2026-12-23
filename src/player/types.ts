/** One playable item, whichever provider it comes from. */
export interface Track {
  /** Unique inside the provider. */
  id: string;
  provider: string;
  title: string;
  artist?: string;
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
  /** Takes over a track that already plays (or is paused) on the device, without starting anything (remote control only). */
  attach?(url: string, position: number, duration: number, playing: boolean): void;
  /** Subscribes to the backend's events; returns the unsubscribe function. */
  on(listener: (event: BackendEvent) => void): () => void;
}

export type BackendEvent =
  { type: 'time'; position: number; duration: number } | { type: 'ended' } | { type: 'error'; message: string };
