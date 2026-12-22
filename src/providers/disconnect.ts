import { player } from '../player/playerStore';
import { chooseDevice } from '../player/spotifyRemote';
import { folders } from './folders';
import { pins } from './pins';
import { spotifyLogout } from './spotify';

/**
 * Disconnects the Spotify account and deletes what came from it (Spotify's Developer Terms, section V: the data of a
 * disconnected account has to be deleted, within five days at the latest): the login, the playback device, the pins,
 * which playlists are in which folder, and the Spotify songs in the queue. The folders themselves are the user's own
 * and stay. Nothing is kept on a server, so this is all of it.
 */
export function disconnectSpotify(): void {
  player.dropProvider('spotify');
  spotifyLogout();
  chooseDevice('');
  pins.clear();
  folders.forgetPlaylists();
}
