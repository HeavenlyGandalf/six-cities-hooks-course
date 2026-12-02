import type {ActionReducerMapBuilder} from '@reduxjs/toolkit';
import type {Offer, OfferPreview} from '../../types/offer';
import {logout} from '../user/thunks';
import {toggleFavorite} from './thunks';
import {favoriteIntent, favoriteSettled} from './intent';

interface PendingFavorite {requestId: string; previous: boolean}
export interface FavoriteSync {
  logoutRequestId: string | null;
  intents: Record<string, {stopped: boolean; owner: string; desired: boolean; confirmed: boolean; version: number} | undefined>;
  favoriteRequestId: string | null;
  pending: Record<string, PendingFavorite | undefined>;
  flags: Record<string, {value: boolean; revision: number} | undefined>;
  revision: number;
  snapshots: Record<string, number | undefined>;
}
export const createFavoriteSync = (): FavoriteSync => ({logoutRequestId: null, intents: {}, favoriteRequestId: null, pending: {}, flags: {}, revision: 0, snapshots: {}});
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
    return flag && (flag.revision > revision || sync.pending[item.id] || sync.intents[item.id]) ? {...item, isFavorite: flag.value} : item;
  });
}
interface SyncedState {sync: FavoriteSync}
// Each slice owns its own guards: a late lifecycle action cannot revive an old session.
export function addFavoriteCases<S extends SyncedState>(builder: ActionReducerMapBuilder<S>, items: (state: S) => FavoriteItem[]) {
  builder.addCase(logout.pending, (draft, action) => {
    const state = draft as S;
    state.sync.logoutRequestId = action.meta.requestId;
    Object.values(state.sync.intents).forEach((intent) => {
      if (intent) {
        intent.stopped = true;
      }
    });
  }).addCase(logout.rejected, (draft, action) => {
    const state = draft as S;
    if (state.sync.logoutRequestId === action.meta.requestId) {
      state.sync.logoutRequestId = null;
    }
  }).addCase(favoriteIntent, (draft, action) => {
    const state = draft as S;
    const {offerId, owner, status, confirmed} = action.payload;
    const current = state.sync.intents[offerId];
    state.sync.intents[offerId] = {stopped: false, owner: current?.owner ?? owner, desired: status, confirmed: current?.confirmed ?? confirmed, version: (current?.version ?? 0) + 1};
    state.sync.flags[offerId] = {value: status, revision: ++state.sync.revision};
    items(state).filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = status;
    });
  }).addCase(favoriteSettled, (draft, action) => {
    const state = draft as S;
    const {offerId, owner} = action.payload;
    const intent = state.sync.intents[offerId];
    if (intent?.owner !== owner) {
      return;
    }
    state.sync.flags[offerId] = {value: intent.confirmed, revision: ++state.sync.revision};
    items(state).filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = intent.confirmed;
    });
    state.sync.intents[offerId] = undefined;
  }).addCase(toggleFavorite.pending, (draft, action) => {
    const state = draft as S;
    const {offerId, status} = action.meta.arg;
    const entries = items(state);
    state.sync.pending[offerId] = {requestId: action.meta.requestId, previous: entries.find((item) => item.id === offerId)?.isFavorite ?? !status};
    state.sync.flags[offerId] = {value: status, revision: ++state.sync.revision};
    const value = state.sync.intents[offerId]?.desired ?? status;
    state.sync.flags[offerId].value = value;
    entries.filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = value;
    });
  }).addCase(toggleFavorite.fulfilled, (draft, action) => {
    const state = draft as S;
    const {offerId} = action.meta.arg;
    if (state.sync.pending[offerId]?.requestId !== action.meta.requestId) {
      return;
    }
    const intent = state.sync.intents[offerId];
    if (intent) {
      intent.confirmed = action.payload.isFavorite;
    }
    const value = intent?.desired ?? action.payload.isFavorite;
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
    const value = state.sync.intents[offerId]?.desired ?? pending.previous;
    state.sync.flags[offerId] = {value, revision: ++state.sync.revision};
    items(state).filter((item) => item.id === offerId).forEach((item) => {
      item.isFavorite = value;
    });
    state.sync.pending[offerId] = undefined;
  });
}
