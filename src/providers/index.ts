import { deezerProvider } from './deezer';
import { localProvider } from './local';
import { spotifyProvider } from './spotify';
import { youtubeProvider } from './youtube';
import type { MusicProvider } from '../player/types';

export const PROVIDERS: MusicProvider[] = [localProvider, spotifyProvider, deezerProvider, youtubeProvider];
