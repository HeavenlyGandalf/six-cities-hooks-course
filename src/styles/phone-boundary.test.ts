import {act, renderHook} from '@testing-library/react';
import {useMediaQuery} from '../hooks/use-media-query/use-media-query';
import {expect, it} from 'vitest';
import {PHONE_MEDIA_QUERY} from '../const';
import {installMatchMedia, setWidth} from '../mocks/match-media';
import mainStyles from './pages/main.css?raw';
import sharedStyles from './main.css?raw';
import favoritesStyles from './pages/favorites.css?raw';

it('keeps fractional widths below tablet inside the phone contract', () => {
  installMatchMedia(767.5);
  expect(window.matchMedia(PHONE_MEDIA_QUERY).matches).toBe(true);
  installMatchMedia(768);
  expect(window.matchMedia(PHONE_MEDIA_QUERY).matches).toBe(false);
  for (const css of [mainStyles, sharedStyles, favoritesStyles]) {
    expect(css).toContain('@media (width < 768px)');
    expect(css).not.toContain('(max-width: 767px)');
  }
});

it('updates the actual hook across the fractional phone boundary in both directions', () => {
  installMatchMedia(767.5);
  const {result} = renderHook(() => useMediaQuery(PHONE_MEDIA_QUERY));
  expect(result.current).toBe(true);
  act(() => {
    setWidth(768);
  });
  expect(result.current).toBe(false);
  act(() => {
    setWidth(767.5);
  });
  expect(result.current).toBe(true);
});
