import { localProvider } from './local';
import { spotifyProvider } from './spotify';
import type { MusicProvider } from '../player/types';

export const PROVIDERS: MusicProvider[] = [localProvider, spotifyProvider];
