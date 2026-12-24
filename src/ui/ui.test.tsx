import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { openMenu } = vi.hoisted(() => ({ openMenu: vi.fn() }));
vi.mock('@dungeon-manager/host', () => ({
  openExtensionView: vi.fn(),
  openMenu,
  Icon: () => null,
  beginOAuth: undefined,
  oauthRedirectUri: undefined,
  hostPlatform: undefined,
}));
import bard from '../index';
import { memoryStorage, plainOrderStorage } from '../test/memoryStorage';
import { createPlayer } from '../player/playerStore';
import { loadViewMode } from './libraryHooks';
import { BardTab } from './BardTab';
import { formatTime } from './format';
import { PlaybackBar } from './PlaybackBar';
import { PlayingView } from './PlayingView';
import { createNav } from './nav';
import type { LibraryApi } from '../providers/spotifyLibrary';
import { QueueView } from './QueueView';
import { createFolders } from '../providers/folders';
import { neededScopes, spotifyAuth, spotifyLogout } from '../providers/spotify';

const backend = () => ({
  load() {},
  play: async () => {},
  pause() {},
  seek() {},
  setVolume() {},
  on: () => () => {},
});

const track = { id: '1', provider: 'local', title: 'Tavern song', url: 'u1' };

describe('Bard UI', () => {
  it('formats times', () => {
    expect(formatTime(187)).toBe('3:07');
    expect(formatTime(NaN)).toBe('--:--');
  });

  it('declares a toolbar icon, a tab and a bottom bar', () => {
    expect(bard.toolbarItems?.[0].label).toBe('Music');
    expect(bard.views?.[0].id).toBe('bard.music');
    expect(bard.shell?.[0].placement).toBe('bottom');
    expect(bard.toolbarItems?.[0].view).toBe('bard.music');
    expect(bard.commands?.every((c) => c.id.startsWith('bard.'))).toBe(true);
  });

  it('hides the bar on a phone while the now-playing page shows', async () => {
    const asPhone = (phone: boolean) =>
      vi.stubGlobal('matchMedia', () => ({
        matches: phone,
        addEventListener() {},
        removeEventListener() {},
      }));
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    await p.playQueue([track]);
    asPhone(true);
    render(<PlaybackBar p={p} n={n} />);
    expect(screen.getByRole('region', { name: 'Playback bar' })).toBeTruthy();
    act(() => n.go({ page: 'playing' }));
    expect(screen.queryByRole('region', { name: 'Playback bar' })).toBeNull();
    act(() => n.go({ page: 'library' }));
    expect(screen.getByRole('region', { name: 'Playback bar' })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('keeps the bar on a wide window while the now-playing page shows', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    await p.playQueue([track]);
    render(<PlaybackBar p={p} n={n} />);
    act(() => n.go({ page: 'playing' }));
    expect(screen.getByRole('region', { name: 'Playback bar' })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('space pauses and plays inside the tab and the bar, but not on a button or in a field', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    render(
      <>
        <BardTab p={p} n={n} />
        <PlaybackBar p={p} n={n} />
      </>,
    );
    await act(() => p.playQueue([track]));
    expect(p.getState().playing).toBe(true);
    const bar = screen.getByRole('region', { name: 'Playback bar' });
    fireEvent.keyDown(within(bar).getByRole('slider', { name: /position|seek/i }), { key: ' ' });
    expect(p.getState().playing).toBe(false);
    act(() => n.go({ page: 'settings' }));
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('heading', { name: 'Settings' }), { key: ' ' });
    });
    expect(p.getState().playing).toBe(true);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Stop' }), { key: ' ' });
    expect(p.getState().playing).toBe(true);
  });

  it('shows the bar while a track is loaded, and not when it is switched off in the settings', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    render(
      <>
        <BardTab p={p} n={n} />
        <PlaybackBar p={p} n={n} />
      </>,
    );
    act(() => n.go({ page: 'settings' }));
    expect(screen.queryByRole('region', { name: 'Playback bar' })).toBeNull();
    await act(() => p.playQueue([track]));
    expect(screen.getByRole('region', { name: 'Playback bar' })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Show the playback bar/));
    expect(screen.queryByRole('region', { name: 'Playback bar' })).toBeNull();
    fireEvent.click(screen.getByLabelText(/Show the playback bar/));
    expect(screen.getByRole('region', { name: 'Playback bar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByRole('region', { name: 'Playback bar' })).toBeNull();
  });

  it('offers the Spotify login', () => {
    localStorage.clear();
    render(<BardTab p={createPlayer(backend)} />);
    // The terms of use and the privacy notice have to be accepted first.
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeDisabled();
    expect(screen.getByText('Terms of use')).toBeInTheDocument();
    expect(screen.getByText(/takes no\s+responsibility for any damage/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/accept the terms of use/));
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeEnabled();
    expect(screen.getByText(/only its owner and a few invited users/)).toBeInTheDocument();
    expect(screen.queryByText('Deezer')).toBeNull();
  });
});

describe('Music tab', () => {
  const sp = (n: number) => ({
    id: `s${n}`,
    provider: 'spotify',
    title: `Song ${n}`,
    url: `spotify:track:s${n}`,
    duration: 61,
  });
  const pl = { kind: 'playlist' as const, id: 'p1', title: 'Tavern', subtitle: 'By Me · 2 songs' };
  const api: LibraryApi = {
    list: async (kind) => (kind === 'playlist' ? [pl] : []),
    tracks: async (item) => ({ items: item.kind === 'liked' ? [sp(1), sp(2)] : [sp(3)], total: 2, next: null }),
    artistAlbums: async () => [],
  };
  const signIn = () =>
    localStorage.setItem(
      'bard.spotify',
      JSON.stringify({
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: Date.now() + 1e7,
        scope: neededScopes().join(' '),
      }),
    );

  it('lets the user log in with their own Spotify client ID, and rejects one that is not an ID', () => {
    localStorage.clear();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={createNav()} api={api} />);
    fireEvent.click(screen.getByLabelText(/accept the terms of use/));
    // The steps for making one name the redirect URI to register.
    expect(screen.getByText(/add exactly this address/)).toBeInTheDocument();
    const box = screen.getByLabelText('Spotify client ID');
    fireEvent.change(box, { target: { value: 'not an id' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in with Spotify' }));
    expect(screen.getByText(/not a Spotify client ID/)).toBeInTheDocument();
    const own = '0123456789abcdef0123456789abcdef';
    fireEvent.change(box, { target: { value: own } });
    expect(screen.getByText(own, { selector: 'code' })).toBeInTheDocument(); // "in use" shows it at once
    fireEvent.click(screen.getByRole('button', { name: 'Log in with Spotify' }));
    expect(localStorage.getItem('bard.spotify')).toContain(own); // saved before the browser opens
    localStorage.clear();
  });

  it('offers the login first', () => {
    localStorage.clear();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={createNav()} api={api} />);
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/accept the terms of use/));
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeEnabled();
    localStorage.clear();
  });

  it('deletes what came from the account when it is disconnected', () => {
    signIn();
    localStorage.setItem('bard.pins', '["playlist:1"]');
    localStorage.setItem('bard.spotify.device', 'dev');
    const n = createNav();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={n} api={api} />);
    act(() => n.go({ page: 'settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(localStorage.getItem('bard.pins')).toBeNull();
    expect(localStorage.getItem('bard.spotify.device')).toBeNull();
    expect(spotifyAuth()).toBe('signed-out');
    localStorage.clear();
  });

  it('shows panels, opens one, plays a song and goes back', async () => {
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    render(<BardTab p={p} n={createNav()} api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Liked Songs' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Play Song 2' }));
    expect(p.getState().index).toBe(1);
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s1', 's2']);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: 'Open Tavern' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play Tavern' }));
    await screen.findByRole('button', { name: 'Open Tavern' });
    await act(async () => {});
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s3']);
    localStorage.clear();
  });

  it('shows the collection button as a play or pause icon, without text', async () => {
    localStorage.clear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    render(<BardTab p={p} n={createNav()} api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Liked Songs' }));
    await screen.findByRole('button', { name: 'Play Song 2' });
    const button = document.querySelector<HTMLButtonElement>('.bard-actions button')!;
    expect(button).toHaveAccessibleName('Play');
    expect(button).toHaveTextContent('');
    fireEvent.click(button);
    await act(async () => {});
    expect(button).toHaveAccessibleName('Pause');
    fireEvent.click(button);
    await act(async () => {});
    expect(p.getState().playing).toBe(false);
    expect(button).toHaveAccessibleName('Play');
    localStorage.clear();
  });

  it('has a shuffle toggle on a playlist and in the queue that swaps its icon', async () => {
    localStorage.clear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    render(<BardTab p={p} n={n} api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Liked Songs' }));
    const toggle = await screen.findByRole('button', { name: 'Shuffle' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveAttribute('title', 'Shuffle: off');
    fireEvent.click(toggle);
    expect(p.getState().shuffle).toBe(true);
    expect(screen.getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true');
    act(() => n.go({ page: 'queue' }));
    const inQueue = screen.getByRole('button', { name: 'Shuffle' });
    expect(inQueue).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(inQueue);
    expect(p.getState().shuffle).toBe(false);
    localStorage.clear();
  });

  it('opens the now-playing page when the bar is pressed (but not by its buttons), with every control and shuffle', async () => {
    localStorage.clear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    await act(() => p.playQueue([sp(1), sp(2), sp(3)].map((t) => ({ ...t, image: 'https://i.example/c.jpg' }))));
    render(
      <>
        <PlaybackBar p={p} n={n} />
        <BardTab p={p} n={n} api={api} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' })); // a button of the bar: no navigation
    expect(n.getState().route.page).toBe('library');
    fireEvent.click(screen.getByRole('button', { name: 'Open now playing' }));
    expect(n.getState().route.page).toBe('playing');
    const view = within(screen.getByRole('region', { name: 'Now playing' }));
    expect(view.getByRole('img', { name: 'Cover of Song 2' })).toBeInTheDocument();
    for (const name of ['Shuffle', 'Previous', 'Next', 'Stop', 'Show queue', /^Repeat/, /^(Play|Pause)$/])
      expect(view.getByRole('button', { name })).toBeInTheDocument();
    expect(view.getByLabelText('Position')).toBeInTheDocument();
    expect(view.getByLabelText('Volume')).toBeInTheDocument();
    fireEvent.click(view.getByRole('button', { name: 'Shuffle' }));
    expect(p.getState().shuffle).toBe(true);
    fireEvent.click(view.getByRole('button', { name: 'Show queue' }));
    expect(n.getState().route.page).toBe('queue');
    localStorage.clear();
  });

  it('opens the queue from the playback bar and lists what is next', async () => {
    localStorage.clear();
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    render(
      <>
        <BardTab p={p} n={n} api={api} />
        <PlaybackBar p={p} n={n} />
      </>,
    );
    await act(() => p.playQueue([sp(1), sp(2), sp(3)]));
    // A Spotify song playing: the bar carries the Spotify logo as a link back to Spotify.
    expect(within(screen.getByRole('region', { name: 'Playback bar' })).getByRole('link')).toHaveAttribute(
      'href',
      'https://open.spotify.com/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show queue' }));
    expect(n.getState().route.page).toBe('queue');
    expect(screen.getByText('Next up')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Song 2' }));
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s1', 's3']);
  });

  it('numbers the tracks of albums only, not those of playlists, liked songs or the queue', async () => {
    localStorage.clear();
    signIn();
    const album = { kind: 'album' as const, id: 'a1', title: 'Alb', subtitle: '2020 · Ar' };
    const albumApi: LibraryApi = { ...api, list: async (kind) => (kind === 'album' ? [album] : [pl]) };
    const n = createNav();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={n} api={albumApi} />);
    act(() => n.go({ page: 'collection', item: album }));
    const row = await screen.findByRole('button', { name: 'Play Song 3' });
    expect(row.querySelector('.bard-row__digit')).toHaveTextContent('1');
    act(() => n.go({ page: 'collection', item: pl }));
    const plain = await screen.findByRole('button', { name: 'Play Song 3' });
    expect(plain.querySelector('.bard-row__num')).toBeNull();
    expect(plain.closest('li')).toHaveClass('bard-row--plain');
    localStorage.clear();
  });

  it('shows the cover as an enlargeable portrait button on a collection page', async () => {
    localStorage.clear();
    signIn();
    const n = createNav();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={n} api={api} />);
    act(() => n.go({ page: 'collection', item: { ...pl, image: 'https://img/x.jpg' } }));
    const button = await screen.findByRole('button', { name: /Enlarge cover of/ });
    expect(button).toHaveClass('portrait');
    fireEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Close cover', hidden: true })).toBeInTheDocument();
    localStorage.clear();
  });

  it('searches the library and hides the new-folder option', async () => {
    signIn();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={createNav()} api={api} />);
    expect(await screen.findByRole('button', { name: 'Open Tavern' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New folder/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Search your library'), { target: { value: 'liked' } });
    expect(screen.queryByRole('button', { name: 'Open Tavern' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Liked Songs' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search your library'), { target: { value: 'zzz' } });
    expect(screen.getByText(/matches/)).toBeInTheDocument();
    localStorage.clear();
  });

  it('pins a panel to the top from its right-click menu', async () => {
    localStorage.clear();
    openMenu.mockClear();
    signIn();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={createNav()} api={api} />);
    const order = () => screen.getAllByRole('button', { name: /^Open / }).map((b) => b.getAttribute('aria-label'));
    const pinFromMenu = (label: string, expected: string) => {
      openMenu.mockClear();
      fireEvent.contextMenu(screen.getByRole('button', { name: label }).closest('li')!);
      const items = (
        openMenu.mock.calls[0] as [unknown, { label?: string; danger?: boolean; onSelect?: () => void }[]]
      )[1];
      expect(items.find((i) => i.label === 'Unpin')?.danger ?? expected !== 'Unpin').toBe(true); // Unpin is red
      const pin = items.find((i) => i.label === expected)!;
      expect(pin).toBeDefined();
      act(() => pin.onSelect!());
    };
    await screen.findByRole('button', { name: 'Open Tavern' });
    expect(order()).toEqual(['Open Liked Songs', 'Open Tavern']);
    expect(screen.queryByRole('button', { name: /^Pin / })).toBeNull(); // no button: it is a right-click option
    pinFromMenu('Open Tavern', 'Pin to top');
    expect(order()).toEqual(['Open Tavern', 'Open Liked Songs']);
    expect(screen.getByRole('separator')).toBeInTheDocument(); // after the pinned ones
    expect(screen.getByRole('img', { name: 'Pinned' })).toBeInTheDocument();
    pinFromMenu('Open Tavern', 'Unpin');
    expect(order()).toEqual(['Open Liked Songs', 'Open Tavern']);
    expect(screen.queryByRole('separator')).toBeNull();
    localStorage.clear();
  });

  it('adds a playlist to the queue from its right-click menu', async () => {
    localStorage.clear();
    openMenu.mockClear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    await act(() => p.playQueue([sp(9)]));
    render(<BardTab p={p} n={createNav()} api={api} />);
    await screen.findByRole('button', { name: 'Open Tavern' });
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Open Tavern' }).closest('li')!);
    const items = (openMenu.mock.calls[0] as [unknown, { label?: string; onSelect?: () => void }[]])[1];
    // Grouped by meaning (go, playback), with icons.
    expect(items.map((i) => i.label ?? '|')).toEqual([
      'Open',
      '|',
      'Play now',
      'Play after current song',
      'Play next',
      'Add to queue',
      '|',
      'Pin to top',
    ]);
    expect((items as unknown as (string | { icon?: string })[]).every((i) => typeof i === 'string' || !!i.icon)).toBe(
      true,
    );
    await act(async () => items.find((i) => i.label === 'Add to queue')!.onSelect!());
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s9', 's3']);
    expect(p.getState().index).toBe(0); // what plays keeps playing
    await act(async () => items.find((i) => i.label === 'Play after current song')!.onSelect!());
    // The song that plays stays and the queued one stays in front; the playlist is the rest of the list after them.
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s9', 's3', 's3']);
    expect(p.getState().queue.map((t) => !!t.queued)).toEqual([false, true, false]);
    expect(p.getState().index).toBe(0);
    localStorage.clear();
  });

  it('adds a single song to the queue from its right-click menu', async () => {
    localStorage.clear();
    openMenu.mockClear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    await act(() => p.playQueue([sp(9)]));
    const n = createNav();
    render(<BardTab p={p} n={n} api={api} />);
    await screen.findByRole('button', { name: 'Open Tavern' });
    act(() => n.go({ page: 'collection', item: pl }));
    fireEvent.contextMenu((await screen.findByRole('button', { name: 'Play Song 3' })).closest('li')!);
    const [, items, label] = openMenu.mock.calls[0] as [
      unknown,
      { label?: string; icon?: string; onSelect?: () => void }[],
      string,
    ];
    expect(label).toBe('Song 3');
    expect(items.map((i) => i.label)).toEqual(['Play now', 'Play next', 'Add to queue']);
    expect(items.every((i) => !!i.icon)).toBe(true);
    await act(async () => items[2].onSelect!());
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s9', 's3']);
    expect(p.getState().index).toBe(0); // what plays keeps playing
    localStorage.clear();
  });

  it('switches the library between big tiles and a list (small tiles are switched off), and remembers it', async () => {
    localStorage.clear();
    signIn();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={createNav()} api={api} />);
    await screen.findByRole('button', { name: 'Open Tavern' });
    const grid = () => screen.getByRole('button', { name: 'Open Tavern' }).closest('ul')!;
    // The three view options are icons instead of text: named for screen readers, no visible words.
    for (const name of ['Big tiles', 'List'])
      expect(screen.getByRole('radio', { name }).closest('label')).toHaveTextContent(/^$/);
    expect(screen.getByRole('radio', { name: 'All' }).closest('label')).toHaveTextContent('All'); // the kinds keep text
    expect(grid()).not.toHaveClass('bard-grid--list');
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(grid()).toHaveClass('bard-grid--list');
    expect(localStorage.getItem('bard.view')).toBe('list');
    expect(screen.queryByRole('radio', { name: 'Small tiles' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Big tiles' }));
    expect(grid().className).toBe('bard-grid');
    localStorage.setItem('bard.view', 'small'); // a choice saved while the view existed falls back to big tiles
    expect(loadViewMode()).toBe('tiles');
    localStorage.clear();
  });

  it('titles the tab Bard, with the Spotify logo after it once logged in, and logs out in the settings only', () => {
    signIn();
    const n = createNav();
    render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={n} api={api} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bard');
    expect(screen.getByRole('img', { name: 'Spotify' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    act(() => n.go({ page: 'settings' }));
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    act(() => spotifyLogout());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bard');
    expect(screen.queryByRole('img', { name: 'Spotify' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeInTheDocument();
    localStorage.clear();
  });

  it('opens Spotify from its logo: the website when the app does not take the link', () => {
    vi.useFakeTimers();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      signIn();
      render(<BardTab p={createPlayer(backend, plainOrderStorage())} n={createNav()} api={api} />);
      fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('link'));
      expect(open).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2000);
      expect(open).toHaveBeenCalledWith('https://open.spotify.com/', '_blank', 'noopener,noreferrer');
    } finally {
      vi.useRealTimers();
      open.mockRestore();
      localStorage.clear();
    }
  });

  it('opens a folder like a library of its own and leaves it with back', async () => {
    signIn();
    const f = createFolders(memoryStorage());
    const folder = f.create('Boss fights')!;
    f.file('p1', folder.id);
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    // The tab reads the app-wide folders, so file into those too.
    const { folders } = await import('../providers/folders');
    const real = folders.create('Boss fights')!;
    folders.file('p1', real.id);
    render(<BardTab p={p} n={n} api={api} />);
    expect(await screen.findByRole('button', { name: 'Open folder Boss fights' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Tavern' })).toBeNull(); // filed away
    fireEvent.click(screen.getByRole('button', { name: 'Open folder Boss fights' }));
    expect(await screen.findByRole('button', { name: 'Open Tavern' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: 'Open folder Boss fights' })).toBeInTheDocument();
    folders.remove(real.id);
    localStorage.clear();
  });

  it('drags songs inside next up and between next up and the queue', async () => {
    localStorage.clear();
    const p = createPlayer(backend, plainOrderStorage());
    render(<QueueView p={p} />);
    await act(() => p.playQueue([sp(1), sp(2), sp(3), sp(4)]));
    const row = (title: string) => screen.getByRole('button', { name: `Play ${title}` }).closest('li')!;
    const dataTransfer = { setData() {}, effectAllowed: '', dropEffect: '' };
    const ids = () => p.getState().queue.map((t) => t.id);

    // Reorder inside next up: song 4 onto the place of song 2.
    fireEvent.dragStart(row('Song 4'), { dataTransfer });
    fireEvent.dragOver(row('Song 2'), { dataTransfer });
    fireEvent.drop(row('Song 2'), { dataTransfer });
    expect(ids()).toEqual(['s1', 's4', 's2', 's3']);
    expect(p.getState().index).toBe(0);

    // Next up -> into the (empty) queue by dropping on its list.
    fireEvent.dragStart(row('Song 3'), { dataTransfer });
    fireEvent.dragOver(screen.getByRole('list', { name: 'Your queue' }), { dataTransfer });
    fireEvent.drop(screen.getByRole('list', { name: 'Your queue' }), { dataTransfer });
    expect(ids()).toEqual(['s1', 's3', 's4', 's2']);
    expect(p.getState().queue[1].queued).toBe(true);
    expect(screen.getByRole('list', { name: 'Your queue' })).toContainElement(row('Song 3'));

    // Queue -> into next up, before song 2: it takes its place among the songs coming from the list.
    fireEvent.dragStart(row('Song 3'), { dataTransfer });
    fireEvent.dragOver(row('Song 2'), { dataTransfer });
    fireEvent.drop(row('Song 2'), { dataTransfer });
    expect(ids()).toEqual(['s1', 's4', 's3', 's2']);
    expect(p.getState().queue.some((t) => t.queued)).toBe(false);
  });

  it('offers Play and Remove in the right-click menu of a queued song', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    render(<QueueView p={p} />);
    await act(() => p.playQueue([sp(1), sp(2), sp(3)]));
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Play Song 2' }).closest('li')!, {
      clientX: 5,
      clientY: 6,
    });
    expect(openMenu).toHaveBeenCalledOnce();
    const [at, items, label] = openMenu.mock.calls[0] as [unknown, { label?: string; onSelect?: () => void }[], string];
    expect(at).toEqual({ x: 5, y: 6 });
    expect(label).toBe('Song 2');
    expect(items.map((i) => i.label)).toEqual(['Play now', undefined, 'Remove from queue']);
    act(() => items[2].onSelect!());
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s1', 's3']);
  });

  it('drops a song dragged from a playlist (maybe of another Bard tab) into the queue lists', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    await act(() => p.playQueue([sp(1), sp(2), sp(3)]));
    const n = createNav();
    const { unmount } = render(<BardTab p={p} n={n} api={api} />);
    act(() => n.go({ page: 'collection', item: pl }));
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
    fireEvent.dragStart((await screen.findByRole('button', { name: 'Play Song 3' })).closest('li')!, { dataTransfer });
    unmount(); // the other tab is a different component: the drag only needs the page
    render(<QueueView p={p} />);
    const ids = () => p.getState().queue.map((x) => x.id);
    fireEvent.dragOver(screen.getByRole('list', { name: 'Next up' }), { dataTransfer });
    fireEvent.drop(screen.getByRole('list', { name: 'Your queue' }), { dataTransfer });
    expect(ids()).toEqual(['s1', 's3', 's2', 's3']);
    expect(
      p
        .getState()
        .queue.filter((x) => x.queued)
        .map((x) => x.id),
    ).toEqual(['s3']);
  });

  it('swipes a song right to add it to the queue and left to play it next', async () => {
    localStorage.clear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    await act(() => p.playQueue([sp(8), sp(9)]));
    p.enqueue([sp(7)]);
    const n = createNav();
    render(<BardTab p={p} n={n} api={api} />);
    act(() => n.go({ page: 'collection', item: pl }));
    const row = (await screen.findByRole('button', { name: 'Play Song 3' })).closest('li')!;
    const swipe = (to: number) => {
      fireEvent.touchStart(row, { touches: [{ clientX: 100, clientY: 50 }] });
      fireEvent.touchMove(row, { touches: [{ clientX: 100 + to, clientY: 52 }] });
      fireEvent.touchEnd(row);
    };
    const ids = () => p.getState().queue.map((x) => x.id);
    swipe(30); // too short
    expect(ids()).toEqual(['s8', 's7', 's9']);
    swipe(90); // right: after the songs queued before
    expect(ids()).toEqual(['s8', 's7', 's3', 's9']);
    swipe(-90); // left: right after the current song
    expect(ids()).toEqual(['s8', 's3', 's7', 's3', 's9']);
    localStorage.clear();
  });

  it('grows the swipe icon of a song in from its side while the finger moves', async () => {
    localStorage.clear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    const n = createNav();
    render(<BardTab p={p} n={n} api={api} />);
    act(() => n.go({ page: 'collection', item: pl }));
    const row = (await screen.findByRole('button', { name: 'Play Song 3' })).closest('li')!;
    fireEvent.touchStart(row, { touches: [{ clientX: 100, clientY: 50 }] });
    fireEvent.touchMove(row, { touches: [{ clientX: 132, clientY: 52 }] });
    const area = row.querySelector<HTMLElement>('.bard-swipe--right')!;
    expect(area.style.getPropertyValue('--swipe')).toBe('0.375'); // 24 of the 64 px that count (the first 8 are the slop)
    expect(area.style.getPropertyValue('--dx')).toBe('24px'); // as wide as the row has moved
    expect(row.querySelector('.bard-row__slide--swiping')).not.toBeNull();
    fireEvent.touchEnd(row);
    expect(row.querySelector('.bard-swipe')).toBeNull();
    localStorage.clear();
  });

  it('swipes the now-playing card: left skips, right plays the song before, sliders are left alone', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    const songs = [1, 2, 3].map((i) => ({ ...track, id: `${i}`, title: `Song ${i}`, url: `u${i}` }));
    await act(() => p.playQueue(songs, 1));
    render(<PlayingView p={p} n={createNav()} />);
    const card = screen.getByRole('region', { name: 'Now playing' });
    const swipe = async (to: number, target: Element = card) => {
      fireEvent.touchStart(target, { touches: [{ clientX: 100, clientY: 50 }] });
      fireEvent.touchMove(target, { touches: [{ clientX: 100 + to, clientY: 52 }] });
      // The neighbouring song's card is sliding in while the finger is down.
      if (target === card && Math.abs(to) > 40)
        expect(card.querySelector('.bard-playing__slide--preview')).toBeTruthy();
      fireEvent.touchEnd(target);
      // A swipe that counts finishes its slide before the song changes.
      await act(async () => void (await new Promise((r) => setTimeout(r, 260))));
    };
    await swipe(90, screen.getByLabelText('Position')); // a slider is not a swipe
    expect(p.getState().index).toBe(1);
    await swipe(30); // too short
    expect(p.getState().index).toBe(1);
    fireEvent.touchStart(card, { touches: [{ clientX: 100, clientY: 50 }] });
    fireEvent.touchMove(card, { touches: [{ clientX: 10, clientY: 52 }] });
    fireEvent.touchEnd(card);
    // Let go far enough: the slide runs on first (the card is sent off to the left) and the song changes after it.
    expect(p.getState().index).toBe(1);
    expect(card.querySelector<HTMLElement>('.bard-playing__turn:last-child')?.style.transform).toContain('-100%');
    await act(async () => void (await new Promise((r) => setTimeout(r, 260))));
    expect(p.getState().index).toBe(2);
    await swipe(90);
    await swipe(90);
    expect(p.getState().index).toBe(0);
    expect(card.querySelector('.bard-playing__slide--preview')).toBeNull();
    // The new song's card stands where it ends: no leftover offset it could glide back from.
    expect(card.querySelector<HTMLElement>('.bard-playing__turn')!.style.transform).toBe('');
  });

  it('tells the position slider how much is played, for its gradient', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    render(<PlaybackBar p={p} n={createNav()} />);
    await act(() => p.playQueue([{ ...track, duration: 200 }]));
    act(() => p.seek(50));
    expect(screen.getByLabelText('Position').style.getPropertyValue('--seek')).toBe('25%');
  });

  it('plays a playlist after the current song when the setting is on, with a different icon and a settings switch', async () => {
    localStorage.clear();
    signIn();
    const p = createPlayer(backend, plainOrderStorage());
    await act(() => p.playQueue([sp(9), sp(8)]));
    const n = createNav();
    render(<BardTab p={p} n={n} api={api} />);
    const playButton = await screen.findByRole('button', { name: 'Play Tavern' });
    expect(playButton).not.toHaveAttribute('title');
    act(() => n.go({ page: 'settings' }));
    fireEvent.click(screen.getByRole('switch', { name: /Play after the current song/ }));
    expect(p.getState().playAfterCurrent).toBe(true);
    act(() => n.go({ page: 'library' }));
    const after = await screen.findByRole('button', { name: 'Play Tavern' });
    expect(after).toHaveAttribute('title', 'Play after the current song'); // and its icon differs
    await act(async () => void fireEvent.click(after));
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s9', 's3']); // s9 keeps playing, the rest is the playlist
    expect(p.getState().index).toBe(0);
    localStorage.clear();
  });

  it('shows the shared navigation in the first Bard tab only', async () => {
    localStorage.clear();
    const shared = await import('./nav');
    const p = createPlayer(backend, plainOrderStorage());
    const a = render(<BardTab p={p} api={api} />);
    const b = render(<BardTab p={p} api={api} />);
    act(() => shared.nav.go({ page: 'queue' }));
    expect(within(a.container).getByRole('radio', { name: 'Queue' })).toBeChecked();
    expect(within(b.container).getByRole('radio', { name: 'Queue' })).not.toBeChecked(); // its own navigation
    a.unmount(); // the second tab takes over the shared navigation
    expect(within(b.container).getByRole('radio', { name: 'Queue' })).toBeChecked();
    act(() => shared.nav.go({ page: 'library' }));
  });

  it('renders the queue view alone', () => {
    render(<QueueView p={createPlayer(backend, plainOrderStorage())} />);
    expect(screen.queryByText(/Nothing queued/)).toBeNull(); // an empty queue shows no text
  });
});

describe('a narrow playback bar', () => {
  const spotifyTrack = { ...track, provider: 'spotify', url: 'spotify:track:t', image: 'https://i.example/c.jpg' };
  const widths: Array<(w: number) => void> = [];
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          widths.push((w) => cb([{ contentRect: { width: w } } as ResizeObserverEntry], this as never));
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    widths.length = 0;
  });

  async function bar() {
    const p = createPlayer(backend, plainOrderStorage());
    render(<PlaybackBar p={p} n={createNav()} />);
    await act(() => p.playQueue([spotifyTrack]));
    return screen.getByRole('region', { name: 'Playback bar' });
  }
  const resize = (w: number) => act(() => widths.forEach((f) => f(w)));

  const wide = 'svg[viewBox="0 0 823.46 225.25"]';
  const round = '.bard-spotify-link--icon svg[viewBox="0 0 236.05 225.25"]';

  it('gives things up as the bar narrows: the full logo becomes the round icon, then the cover goes, then the queue button', async () => {
    const region = await bar();
    resize(900);
    expect(region).not.toHaveClass('bard-bar--no-cover');
    expect(region.querySelector(wide)).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Show queue' })).toBeInTheDocument();
    resize(460);
    expect(region).not.toHaveClass('bard-bar--no-cover');
    expect(region.querySelector(wide)).toBeNull();
    expect(region.querySelector(round)).not.toBeNull();
    resize(383);
    expect(region).toHaveClass('bard-bar--no-cover');
    expect(region.querySelector(round)).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Show queue' })).toBeInTheDocument();
    resize(332);
    expect(screen.queryByRole('button', { name: 'Show queue' })).toBeNull();
    expect(region.querySelector(round)).not.toBeNull();
  });

  it('paints the strip around the bar like the bar, so it reaches the bottom edge', async () => {
    await bar();
    expect(document.documentElement.style.getPropertyValue('--bard-shell-bg')).not.toBe('');
  });
});
