import {createSlice, type PayloadAction} from '@reduxjs/toolkit';
import {RECENT_COUNT} from '../../variant';

export function normalizeRecentIds(ids: string[]): string[] {
  return [...new Set(ids.filter((id) => id.trim().length > 0))].slice(0, RECENT_COUNT);
}

interface RecentlyViewedState {
  ids: string[];
  initialized: boolean;
}

const initialState: RecentlyViewedState = {ids: [], initialized: false};

export const recentlyViewedSlice = createSlice({
  name: 'recentlyViewed',
  initialState,
  reducers: {
    restoreRecentlyViewed(state, action: PayloadAction<string[]>) {
      const ids = normalizeRecentIds(action.payload);
      if (JSON.stringify(state.ids) !== JSON.stringify(ids)) {
        state.ids = ids;
      }
      state.initialized = true;
    },
    recordRecentlyViewed(state, action: PayloadAction<string>) {
      if (!action.payload.trim() || state.ids[0] === action.payload) {
        return;
      }
      state.ids = normalizeRecentIds([action.payload, ...state.ids]);
    },
  },
});

export const {restoreRecentlyViewed, recordRecentlyViewed} = recentlyViewedSlice.actions;
