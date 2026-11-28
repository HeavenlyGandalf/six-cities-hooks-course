import {describe, expect, it} from 'vitest';
import {cityDirection, createHistoryTracker, transitionName} from './view-transition';

describe('view transition identity and direction', () => {
  it('keeps contexts and ambiguous segment boundaries distinct', () => {
    const names = [
      transitionName('offer', '1', 'main'),
      transitionName('offer', '1', 'nearby'),
      transitionName('offer', '1', 'favorites'),
      transitionName('offer-a', 'b', 'main'),
      transitionName('offer', 'a-b', 'main'),
    ];
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((name) => /^vt-[a-z0-9_-]+$/.test(name))).toBe(true);
  });

  it('uses city order and skips the current city', () => {
    expect(cityDirection('Paris', 'Cologne')).toBe('forward');
    expect(cityDirection('Cologne', 'Paris')).toBe('backward');
    expect(cityDirection('Paris', 'Paris')).toBeNull();
  });

  it('distinguishes Back and Forward, including replaced query entries', () => {
    const track = createHistoryTracker('main');
    expect(track('search', 'REPLACE')).toBe('forward');
    expect(track('offer', 'PUSH')).toBe('forward');
    expect(track('nearby', 'PUSH')).toBe('forward');
    expect(track('offer', 'POP')).toBe('backward');
    expect(track('search', 'POP')).toBe('backward');
    expect(track('offer', 'POP')).toBe('forward');
    expect(track('nearby', 'POP')).toBe('forward');
  });

  it('uses browser positions for entries created before mounting', () => {
    const track = createHistoryTracker('current', 3);
    expect(track('older', 'POP', 1)).toBe('backward');
    expect(track('current', 'POP', 3)).toBe('forward');
  });

  it('treats an unseen memory history POP as Back, then recognizes Forward', () => {
    const track = createHistoryTracker('current');
    expect(track('older', 'POP')).toBe('backward');
    expect(track('current', 'POP')).toBe('forward');
  });

  it('discards abandoned forward entries after a new push', () => {
    const track = createHistoryTracker('main');
    track('first', 'PUSH');
    track('main', 'POP');
    track('second', 'PUSH');
    expect(track('main', 'POP')).toBe('backward');
    expect(track('second', 'POP')).toBe('forward');
  });
});
