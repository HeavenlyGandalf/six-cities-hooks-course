import {afterEach, expect, it, vi} from 'vitest';
import {migrateStorage} from './migrate-storage';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it('preserves conflicting legacy drafts', () => {
  localStorage.setItem('sc-alpha-draft-a', 'old draft');
  localStorage.setItem('six-cities-draft-a', 'new draft');
  migrateStorage();
  expect(localStorage.getItem('sc-alpha-draft-a')).toBe('old draft');
  expect(localStorage.getItem('six-cities-draft-a')).toBe('new draft');
});

it('moves a draft and safely repeats migration', () => {
  localStorage.setItem('sc-alpha-draft-a', 'draft');
  migrateStorage();
  migrateStorage();
  expect(localStorage.getItem('six-cities-draft-a')).toBe('draft');
  expect(localStorage.getItem('sc-alpha-draft-a')).toBeNull();
});

it('preserves the source if writing fails', () => {
  localStorage.setItem('sc-alpha-draft-a', 'draft');
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  migrateStorage();
  expect(localStorage.getItem('sc-alpha-draft-a')).toBe('draft');
});
