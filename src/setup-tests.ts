import {RECENTLY_VIEWED_KEY} from './hooks/use-recently-viewed/use-recently-viewed';
import '@testing-library/jest-dom/vitest';
import {cleanup} from '@testing-library/react';
import {afterEach, beforeEach, vi} from 'vitest';
import {installIntersectionObserver} from './mocks/intersection-observer';
import {installMatchMedia, TestWidth, uninstallMatchMedia} from './mocks/match-media';

// В jsdom нет matchMedia: каждый тест начинается с десктопной ширины, телефон тест задаёт сам.
beforeEach(() => {
  installMatchMedia(TestWidth.Desktop);
  installIntersectionObserver();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

// Без globals: true RTL не подключает очистку сам, поэтому DOM чистится после каждого теста.
afterEach(() => {
  cleanup();
  localStorage.removeItem(RECENTLY_VIEWED_KEY);
  uninstallMatchMedia();
});
