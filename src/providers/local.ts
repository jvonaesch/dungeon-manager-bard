import type { MusicProvider, Track } from '../player/types';

export const localProvider: MusicProvider = {
  id: 'local',
  name: 'Local files',
  auth: () => 'none',
  playable: true,
};

/** Display title of a file: the name without its extension. */
export function titleOfFile(name: string): string {
  return name.replace(/\.[^./\\]+$/, '');
}

/** Turns picked audio files into tracks (blob URLs; call `revokeTracks` when they leave the queue for good). */
export function tracksFromFiles(files: Iterable<File>, makeUrl: (f: File) => string = URL.createObjectURL): Track[] {
  return [...files]
    .filter((f) => f.type.startsWith('audio/') || /\.(mp3|ogg|oga|opus|wav|flac|m4a|aac|webm)$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((f, i) => ({
      id: `${i}:${f.name}:${f.size}`,
      provider: 'local',
      title: titleOfFile(f.name),
      url: makeUrl(f),
    }));
}
