import {STORAGE_PREFIX} from '../course-parameters';

const LEGACY_PREFIX = 'sc-alpha';
const LEGACY_DRAFT_PREFIX = `${LEGACY_PREFIX}-draft-`;
const LEGACY_RECENT_KEY = `${LEGACY_PREFIX}-recently-viewed`;

export function migrateStorage(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key !== LEGACY_RECENT_KEY && !key.startsWith(LEGACY_DRAFT_PREFIX)) {
        continue;
      }

      const nextKey = STORAGE_PREFIX + key.slice(LEGACY_PREFIX.length);
      const value = localStorage.getItem(key);
      const existing = localStorage.getItem(nextKey);
      if (existing !== null && existing !== value) {
        continue;
      }
      if (value !== null && existing === null) {
        localStorage.setItem(nextKey, value);
      }

      localStorage.removeItem(key);
    }
  } catch {
    // Storage may be disabled or full. The catalog can still load.
  }
}
