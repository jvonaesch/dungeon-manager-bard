import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const { openMenu } = vi.hoisted(() => ({ openMenu: vi.fn() }));
vi.mock('@dungeon-manager/host', () => ({ openExtensionView: vi.fn(), openMenu }));
import bard from '../index';
import { memoryStorage } from '../test/memoryStorage';
import { createPlayer } from '../player/playerStore';
import { BardTab } from './BardTab';
import { formatTime } from './format';
import { PlaybackBar } from './PlaybackBar';
import { createNav } from './nav';
import type { LibraryApi } from '../providers/spotifyLibrary';
import { QueueView } from './QueueView';
import { createFolders } from '../providers/folders';
import { spotifyLogout } from '../providers/spotify';
import { SCOPES } from '../providers/spotify';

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

  it('shows the bar while a track is loaded, and not when it is switched off in the settings', async () => {
    const p = createPlayer(backend, memoryStorage());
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
    render(<BardTab p={createPlayer(backend)} />);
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
      JSON.stringify({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 1e7, scope: SCOPES.join(' ') }),
    );

  it('offers the login first', () => {
    localStorage.clear();
    render(<BardTab p={createPlayer(backend, memoryStorage())} n={createNav()} api={api} />);
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeEnabled();
  });

  it('shows panels, opens one, plays a song and goes back', async () => {
    signIn();
    const p = createPlayer(backend, memoryStorage());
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

  it('opens the queue from the playback bar and lists what is next', async () => {
    localStorage.clear();
    const p = createPlayer(backend, memoryStorage());
    const n = createNav();
    render(
      <>
        <BardTab p={p} n={n} api={api} />
        <PlaybackBar p={p} n={n} />
      </>,
    );
    await act(() => p.playQueue([sp(1), sp(2), sp(3)]));
    fireEvent.click(screen.getByRole('button', { name: 'Show queue' }));
    expect(n.getState().route.page).toBe('queue');
    expect(screen.getByText('Next up')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Song 2' }));
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s1', 's3']);
  });

  it('searches the library and hides the new-folder option', async () => {
    signIn();
    render(<BardTab p={createPlayer(backend, memoryStorage())} n={createNav()} api={api} />);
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
    render(<BardTab p={createPlayer(backend, memoryStorage())} n={createNav()} api={api} />);
    const order = () => screen.getAllByRole('button', { name: /^Open / }).map((b) => b.getAttribute('aria-label'));
    const pinFromMenu = (label: string, expected: string) => {
      openMenu.mockClear();
      fireEvent.contextMenu(screen.getByRole('button', { name: label }).closest('li')!);
      const items = (openMenu.mock.calls[0] as [unknown, { label?: string; onSelect?: () => void }[]])[1];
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

  it('titles the tab Bard (Spotify) once logged in, and logs out in the settings only', () => {
    signIn();
    const n = createNav();
    render(<BardTab p={createPlayer(backend, memoryStorage())} n={n} api={api} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bard (Spotify)');
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    act(() => n.go({ page: 'settings' }));
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    act(() => spotifyLogout());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Bard');
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeInTheDocument();
    localStorage.clear();
  });

  it('opens a folder like a library of its own and leaves it with back', async () => {
    signIn();
    const f = createFolders(memoryStorage());
    const folder = f.create('Boss fights')!;
    f.file('p1', folder.id);
    const p = createPlayer(backend, memoryStorage());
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

  it('reorders the queue by dragging', async () => {
    localStorage.clear();
    const p = createPlayer(backend, memoryStorage());
    render(<QueueView p={p} />);
    await act(() => p.playQueue([sp(1), sp(2), sp(3), sp(4)]));
    const row = (title: string) => screen.getByRole('button', { name: `Play ${title}` }).closest('li')!;
    const dataTransfer = { setData() {}, effectAllowed: '', dropEffect: '' };
    fireEvent.dragStart(row('Song 4'), { dataTransfer });
    fireEvent.dragOver(row('Song 2'), { dataTransfer });
    fireEvent.drop(row('Song 2'), { dataTransfer });
    expect(p.getState().queue.map((t) => t.id)).toEqual(['s1', 's4', 's2', 's3']);
    expect(p.getState().index).toBe(0);
  });

  it('offers Play and Remove in the right-click menu of a queued song', async () => {
    const p = createPlayer(backend, memoryStorage());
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

  it('renders the queue view alone', () => {
    render(<QueueView p={createPlayer(backend, memoryStorage())} />);
    expect(screen.getByText(/Nothing queued/)).toBeInTheDocument();
  });
});
