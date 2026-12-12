import {expect, it} from 'vitest';
import {PHONE_MEDIA_QUERY} from '../const';
import {installMatchMedia} from '../mocks/match-media';
import mainStyles from './pages/main.css?raw';

it('keeps fractional widths below tablet inside the phone contract', () => {
  installMatchMedia(767.5);
  expect(window.matchMedia(PHONE_MEDIA_QUERY).matches).toBe(true);
  installMatchMedia(768);
  expect(window.matchMedia(PHONE_MEDIA_QUERY).matches).toBe(false);
  expect(mainStyles).toContain('@media (width < 768px)');
});
