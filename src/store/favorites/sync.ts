import type {ActionReducerMapBuilder} from '@reduxjs/toolkit';
import type {Offer, OfferPreview} from '../../types/offer';
import {toggleFavorite} from './thunks';

interface PendingFavorite {requestId: string; previous: boolean}
export interface FavoriteSync {
  favoriteRequestId: string | null;
  pending: Record<string, PendingFavorite | undefined>;
  flags: Record<string, {value: boolean; revision: number} | undefined>;
  revision: number;
  snapshots: Record<string, number | undefined>;
}
export const createFavoriteSync = (): FavoriteSync => ({favoriteRequestId: null, pending: {}, flags: {}, revision: 0, snapshots: {}});
type FavoriteItem = Pick<OfferPreview | Offer, 'id' | 'isFavorite'>;
export function rememberFavoriteFetch(sync: FavoriteSync, requestId: string) {
  sync.snapshots[requestId] = sync.revision;
}
export function forgetFavoriteFetch(sync: FavoriteSync, requestId: string) {
  Reflect.deleteProperty(sync.snapshots, requestId);
}
export function mergeFavoriteFlags<T extends FavoriteItem>(sync: FavoriteSync, items: T[], requestId: string): T[] {
  const revision = sync.snapshots[requestId] ?? sync.revision;
  forgetFavoriteFetch(sync, requestId);
  return items.map((item) => {
    const flag = sync.flags[item.id];
    return flag && (flag.revision > revision || sync.pending[item.id]) ? {...item, isFavorite: flag.value} : item;
  });
}
interface SyncedState {sync: FavoriteSync}
// Each slice owns its own guards: a late lifecycle action cannot revive an old session.
export function addFavoriteCases<S extends SyncedState>(builder: ActionReducerMapBuilder<S>, items: (state: S) => FavoriteItem[]) {
  builder.addCase(toggleFavorite.pending, (draft, action) => {
    const state = draft as S;
    const {offerId, status} = action.meta.arg;
    const entries = items(state);
    state.sync.pending[offerId] = {requestId: action.meta.requestId, previous: entries.find((item) => item.id === offerId)?.isFavorite ?? !status};
    state.sync.flags[offerId] = {value: status, revision: ++state.sync.revision};
    entries.filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = status;
    });
  }).addCase(toggleFavorite.fulfilled, (draft, action) => {
    const state = draft as S;
    const {offerId} = action.meta.arg;
    if (state.sync.pending[offerId]?.requestId !== action.meta.requestId) {
      return;
    }
    const value = action.payload.isFavorite;
    state.sync.flags[offerId] = {value, revision: ++state.sync.revision};
    items(state).filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = value;
    });
    state.sync.pending[offerId] = undefined;
  }).addCase(toggleFavorite.rejected, (draft, action) => {
    const state = draft as S;
    const {offerId} = action.meta.arg;
    const pending = state.sync.pending[offerId];
    if (pending?.requestId !== action.meta.requestId) {
      return;
    }
    state.sync.flags[offerId] = {value: pending.previous, revision: ++state.sync.revision};
    items(state).filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = pending.previous;
    });
    state.sync.pending[offerId] = undefined;
  });
}
