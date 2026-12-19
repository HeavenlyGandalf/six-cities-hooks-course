import {createSlice, type PayloadAction} from '@reduxjs/toolkit';
import {RECENT_COUNT} from '../../course-parameters';

export function normalizeRecentIds(ids: string[]): string[] {
  return [...new Set(ids.filter((id) => id.trim().length > 0))].slice(0, RECENT_COUNT);
}

interface RecentlyViewedState {
  ids: string[];
  initialized: boolean;
  durableIds?: string[];
  pending?: {sequence: number; id: string}[];
  sequence?: number;
  claimed?: number;
}

const initialState: RecentlyViewedState = {ids: [], initialized: false};

export const recentlyViewedSlice = createSlice({
  name: 'recentlyViewed',
  initialState,
  reducers: {
    restoreRecentlyViewed(state, action: PayloadAction<string[]>) {
      const durable = normalizeRecentIds(action.payload);
      if (state.pending) {
        state.durableIds = durable;
      }
      const ids = normalizeRecentIds([...(state.pending ?? []).map((visit) => visit.id).reverse(), ...durable]);
      if (JSON.stringify(state.ids) !== JSON.stringify(ids)) {
        state.ids = ids;
      }
      state.initialized = true;
    },
    claimRecentlyViewed(state, action: PayloadAction<number>) {
      state.claimed = action.payload;
    },
    acknowledgeRecentlyViewed(state, action: PayloadAction<number>) {
      if (state.claimed !== action.payload) {
        return;
      }
      state.pending = (state.pending ?? []).filter((visit) => visit.sequence > action.payload);
      state.claimed = undefined;
      state.ids = normalizeRecentIds([...state.pending.map((visit) => visit.id).reverse(), ...(state.durableIds ?? [])]);
    },
    recordRecentlyViewed(state, action: PayloadAction<string>) {
      if (!action.payload.trim()) {
        return;
      }
      state.sequence = (state.sequence ?? 0) + 1;
      state.pending ??= [];
      state.pending.push({sequence: state.sequence, id: action.payload});
      state.ids = normalizeRecentIds([action.payload, ...state.ids]);
    },
  },
});

export const {restoreRecentlyViewed, recordRecentlyViewed, claimRecentlyViewed, acknowledgeRecentlyViewed} = recentlyViewedSlice.actions;
