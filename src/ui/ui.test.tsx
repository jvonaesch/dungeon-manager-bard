import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@dungeon-manager/host', () => ({ openExtensionView: vi.fn() }));
import bard from '../index';
import { createPlayer } from '../player/playerStore';
import { BardTab } from './BardTab';
import { formatTime } from './format';
import { PlaybackBar } from './PlaybackBar';

const backend = () => ({
  load() {},
  play: async () => {},
  pause() {},
  seek() {},
  setVolume() {},
  on: () => () => {},
});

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

  it('shows the bar only after it is activated from the tab', () => {
    const p = createPlayer(backend);
    render(
      <>
        <BardTab p={p} />
        <PlaybackBar p={p} />
      </>,
    );
    expect(screen.queryByRole('region', { name: 'Playback bar' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Show playback bar'));
    expect(screen.getByRole('region', { name: 'Playback bar' })).toBeInTheDocument();
    act(() => p.setBarOpen(false));
    expect(screen.queryByRole('region', { name: 'Playback bar' })).toBeNull();
  });

  it('offers the Spotify login', () => {
    render(<BardTab p={createPlayer(backend)} />);
    expect(screen.getByRole('button', { name: 'Log in with Spotify' })).toBeEnabled();
    expect(screen.getByText(/only its owner and a few invited users/)).toBeInTheDocument();
    expect(screen.queryByText('Deezer')).toBeNull();
  });
});
