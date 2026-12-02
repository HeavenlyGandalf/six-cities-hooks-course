import {createSlice, isAnyOf} from '@reduxjs/toolkit';
import {RequestStatus} from '../../const';
import type {OfferPreview} from '../../types/offer';
import type {ApiError} from '../../types/api-error';
import {sessionEnded} from '../user/session';
import {login} from '../user/thunks';
import {fetchFavorites} from './thunks';
import {addFavoriteCases, createFavoriteSync, forgetFavoriteFetch, mergeFavoriteFlags, rememberFavoriteFetch, type FavoriteSync} from './sync';

interface FavoritesState {
  items: OfferPreview[];
  status: typeof RequestStatus[keyof typeof RequestStatus];
  error: ApiError | null;
  requestId: string | null;
  sync: FavoriteSync;
}
const initialState: FavoritesState = {items: [], status: RequestStatus.Idle, error: null, requestId: null, sync: createFavoriteSync()};
export const favoritesSlice = createSlice({
  name: 'favorites', initialState, reducers: {},
  extraReducers: (builder) => {
    addFavoriteCases(builder, (state) => state.items);
    builder.addCase(fetchFavorites.pending, (state, action) => {
      if (state.requestId) {
        forgetFavoriteFetch(state.sync, state.requestId);
      }
      state.status = RequestStatus.Loading;
      state.error = null;
      state.requestId = action.meta.requestId;
      rememberFavoriteFetch(state.sync, action.meta.requestId);
    }).addCase(fetchFavorites.fulfilled, (state, action) => {
      if (state.requestId !== action.meta.requestId) {
        forgetFavoriteFetch(state.sync, action.meta.requestId);
        return;
      }
      const revision = state.sync.snapshots[action.meta.requestId] ?? state.sync.revision;
      const items = mergeFavoriteFlags(state.sync, action.payload, action.meta.requestId);
      // Keep pending and newer restored rows at their original positions.
      state.items.forEach((item, index) => {
        const newer = (state.sync.flags[item.id]?.revision ?? 0) > revision;
        if ((state.sync.pending[item.id] || state.sync.intents[item.id] || (newer && item.isFavorite)) && !items.some((candidate) => candidate.id === item.id)) {
          items.splice(index, 0, item);
        }
      });
      state.items = items;
      state.status = RequestStatus.Success;
      state.requestId = null;
    }).addCase(fetchFavorites.rejected, (state, action) => {
      forgetFavoriteFetch(state.sync, action.meta.requestId);
      if (state.requestId !== action.meta.requestId) {
        return;
      }
      state.status = action.meta.aborted ? RequestStatus.Idle : RequestStatus.Error;
      state.error = action.meta.aborted ? null : action.payload ?? null;
      state.requestId = null;
    }).addMatcher(isAnyOf(sessionEnded, login.pending), (state) => {
      Object.assign(state, initialState, {sync: createFavoriteSync()});
    });
  },
});
