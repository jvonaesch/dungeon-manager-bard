import { accessToken, spotifyRequest } from '../providers/spotify';
import type { AudioBackend, BackendEvent } from './types';

/** The part of Spotify's Web Playback SDK that Bard uses (https://developer.spotify.com/documentation/web-playback-sdk). */
export interface SdkTrack {
  uri: string;
}
export interface SdkState {
  paused: boolean;
  /** Milliseconds. */
  position: number;
  duration: number;
  track_window: { current_track: SdkTrack | null; previous_tracks: SdkTrack[] };
}
export interface SdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, callback: (payload: never) => void): void;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(ms: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
  getCurrentState(): Promise<SdkState | null>;
  activateElement(): Promise<void>;
}
export interface SdkNamespace {
  Player: new (options: {
    name: string;
    getOAuthToken: (cb: (token: string) => void) => void;
    volume?: number;
  }) => SdkPlayer;
}

declare global {
  interface Window {
    Spotify?: SdkNamespace;
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

let sdk: Promise<SdkNamespace> | undefined;

/** Loads Spotify's player script once. */
export function loadSdk(): Promise<SdkNamespace> {
  sdk ??= new Promise((resolve, reject) => {
    if (window.Spotify) return resolve(window.Spotify);
    window.onSpotifyWebPlaybackSDKReady = () => resolve(window.Spotify as SdkNamespace);
    const script = document.createElement('script');
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    script.async = true;
    script.onerror = () => {
      sdk = undefined;
      reject(new Error('The Spotify player could not be loaded (offline, or blocked by the app).'));
    };
    document.head.append(script);
  });
  return sdk;
}

export interface SpotifyBackendDeps {
  loadSdk?: () => Promise<SdkNamespace>;
  token?: () => Promise<string | null>;
  /** Starts `uri` on the Bard device (a Web API call). */
  startTrack?: (deviceId: string, uri: string) => Promise<void>;
  /** How often the position is read while playing, in milliseconds. */
  pollMs?: number;
}

/**
 * Plays Spotify tracks through the Web Playback SDK: Bard shows up as a Spotify Connect device and the SDK produces the
 * sound (Premium accounts only). A track is started with the Web API; the position is polled, since the SDK only
 * reports changes. Each track is played on its own, so the queue and repeat stay with the player store.
 */
export function createSpotifyBackend(deps: SpotifyBackendDeps = {}): AudioBackend {
  const getSdk = deps.loadSdk ?? loadSdk;
  const token = deps.token ?? (() => accessToken());
  const startTrack =
    deps.startTrack ??
    ((deviceId, uri) =>
      spotifyRequest<void>(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
        method: 'PUT',
        body: { uris: [uri] },
      }));
  const listeners = new Set<(e: BackendEvent) => void>();
  const emit = (e: BackendEvent) => listeners.forEach((l) => l(e));
  const fail = (message: string) => emit({ type: 'error', message });

  let volume = 0.8;
  let pending = '';
  let current = '';
  let playing = false;
  let device = '';
  let connected: Promise<SdkPlayer> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  const time = (s: SdkState) => emit({ type: 'time', position: s.position / 1000, duration: s.duration / 1000 });

  function onState(s: SdkState | null) {
    if (!s) return;
    playing = !s.paused;
    if (current) time(s);
    // A track that ran out: paused at 0 with itself in the history (the SDK sends no "ended" event).
    if (current && s.paused && s.position === 0 && s.track_window.previous_tracks.some((t) => t.uri === current)) {
      current = '';
      emit({ type: 'ended' });
    }
  }

  function connect(): Promise<SdkPlayer> {
    connected ??= (async () => {
      const { Player } = await getSdk();
      const p = new Player({
        name: 'Dungeon Manager (Bard)',
        getOAuthToken: (cb) => void token().then((t) => t && cb(t)),
        volume,
      });
      const ready = new Promise<string>((resolve, reject) => {
        p.addListener('ready', ((e: { device_id: string }) => resolve(e.device_id)) as (p: never) => void);
        setTimeout(() => reject(new Error('Spotify did not answer. Try again in a moment.')), 15_000);
      });
      p.addListener('player_state_changed', onState as (p: never) => void);
      const problem = (message: string) => ((e: { message?: string }) => fail(message || e.message || '')) as never;
      p.addListener('initialization_error', problem('This app cannot play Spotify (no DRM support).'));
      p.addListener('authentication_error', problem('The Spotify login expired. Log in again.'));
      p.addListener('account_error', problem('Spotify Premium is required to play music in the app.'));
      p.addListener('playback_error', problem(''));
      if (!(await p.connect())) throw new Error('Could not connect to Spotify.');
      device = await ready;
      timer = setInterval(() => {
        if (playing && current) void p.getCurrentState().then(onState);
      }, deps.pollMs ?? 1000);
      return p;
    })().catch((e: unknown) => {
      connected = undefined;
      throw e;
    });
    return connected;
  }

  return {
    load(uri) {
      pending = uri;
      // Starting the audio output has to happen in a click: do it now when the player is already there.
      void connected?.then((p) => p.activateElement());
    },
    async play() {
      const p = await connect();
      if (pending) {
        const uri = pending;
        pending = '';
        current = uri;
        void p.activateElement();
        try {
          await startTrack(device, uri);
        } catch (e) {
          current = '';
          throw e;
        }
        playing = true;
      } else {
        await p.resume();
        playing = true;
      }
    },
    pause() {
      playing = false;
      void connected?.then((p) => p.pause());
    },
    seek(seconds) {
      void connected?.then((p) => p.seek(seconds * 1000));
    },
    setVolume(v) {
      volume = v;
      void connected?.then((p) => p.setVolume(v));
    },
    on(l) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
        if (!listeners.size) clearInterval(timer);
      };
    },
  };
}
