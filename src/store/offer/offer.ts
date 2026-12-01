import {createSlice, isAnyOf} from '@reduxjs/toolkit';
import {addFavoriteCases, createFavoriteSync, forgetFavoriteFetch, mergeFavoriteFlags, rememberFavoriteFetch, type FavoriteSync} from '../favorites/sync';
import {RequestStatus} from '../../const';
import type {Offer, OfferPreview} from '../../types/offer';
import type {ApiError} from '../../types/api-error';
import {sessionEnded} from '../user/session';
import {login} from '../user/thunks';
import {fetchOffer, fetchNearby} from './thunks';

type Status = typeof RequestStatus[keyof typeof RequestStatus];
interface OfferState {
  sync: FavoriteSync;
  offerId: string | null;
  data: Offer | null;
  nearby: OfferPreview[];
  status: Status;
  nearbyStatus: Status;
  error: ApiError | null;
  requestId: string | null;
  nearbyRequestId: string | null;
  sessionRequestId: string | null;
  nearbySessionRequestId: string | null;
  resetFavoriteRequestId: string | null;
  resetNearbyRequestId: string | null;
}
const initialState: OfferState = {
  sync: createFavoriteSync(), offerId: null, data: null, nearby: [], status: RequestStatus.Idle, nearbyStatus: RequestStatus.Idle,
  error: null, requestId: null, nearbyRequestId: null, sessionRequestId: null,
  nearbySessionRequestId: null, resetFavoriteRequestId: null, resetNearbyRequestId: null,
};
export const offerSlice = createSlice({
  name: 'offer', initialState, reducers: {},
  extraReducers: (builder) => {
    addFavoriteCases(builder, (state) => [...(state.data ? [state.data] : []), ...state.nearby]);
    builder.addCase(fetchOffer.pending, (state, action) => {
      if (state.requestId) {
        forgetFavoriteFetch(state.sync, state.requestId);
      }
      if (state.offerId !== action.meta.arg) {
        Object.assign(state, initialState, {sync: state.sync});
      }
      rememberFavoriteFetch(state.sync, action.meta.requestId);
      state.offerId = action.meta.arg;
      state.data = null;
      state.error = null;
      state.status = RequestStatus.Loading;
      state.requestId = action.meta.requestId;
      state.sessionRequestId = action.meta.requestId;
    }).addCase(fetchNearby.pending, (state, action) => {
      if (state.nearbyRequestId) {
        forgetFavoriteFetch(state.sync, state.nearbyRequestId);
      }
      if (state.offerId !== action.meta.arg) {
        Object.assign(state, initialState, {sync: state.sync});
      }
      rememberFavoriteFetch(state.sync, action.meta.requestId);
      state.offerId = action.meta.arg;
      state.nearby = [];
      state.nearbyStatus = RequestStatus.Loading;
      state.nearbyRequestId = action.meta.requestId;
      state.nearbySessionRequestId = action.meta.requestId;
    }).addCase(fetchOffer.fulfilled, (state, action) => {
      if (state.offerId !== action.meta.arg || state.requestId !== action.meta.requestId) {
        forgetFavoriteFetch(state.sync, action.meta.requestId);
        return;
      }
      const [offer] = mergeFavoriteFlags(state.sync, [action.payload], action.meta.requestId);
      state.data = {...offer, isFavorite: state.resetFavoriteRequestId === action.meta.requestId ? false : offer.isFavorite};
      state.status = RequestStatus.Success;
      state.requestId = null;
    }).addCase(fetchNearby.fulfilled, (state, action) => {
      if (state.offerId !== action.meta.arg || state.nearbyRequestId !== action.meta.requestId) {
        forgetFavoriteFetch(state.sync, action.meta.requestId);
        return;
      }
      state.nearby = mergeFavoriteFlags(state.sync, action.payload, action.meta.requestId).map((offer) => ({...offer, isFavorite: state.resetNearbyRequestId === action.meta.requestId ? false : offer.isFavorite}));
      state.nearbyStatus = RequestStatus.Success;
      state.nearbyRequestId = null;
    }).addCase(fetchOffer.rejected, (state, action) => {
      forgetFavoriteFetch(state.sync, action.meta.requestId);
      if (state.offerId !== action.meta.arg || state.requestId !== action.meta.requestId) {
        return;
      }
      state.requestId = null;
      state.status = RequestStatus.Error;
      if (action.meta.aborted) {
        state.status = RequestStatus.Idle;
      } else if (action.payload?.kind === 'not-found') {
        state.status = RequestStatus.NotFound;
      }
      state.error = action.meta.aborted ? null : action.payload ?? null;
    }).addCase(fetchNearby.rejected, (state, action) => {
      forgetFavoriteFetch(state.sync, action.meta.requestId);
      if (state.offerId !== action.meta.arg || state.nearbyRequestId !== action.meta.requestId) {
        return;
      }
      state.nearbyRequestId = null;
      state.nearbyStatus = action.meta.aborted ? RequestStatus.Idle : RequestStatus.Error;
      state.error = action.meta.aborted ? null : action.payload ?? null;
    }).addMatcher(isAnyOf(sessionEnded, login.pending), (state) => {
      if (state.data) {
        state.data.isFavorite = false;
      }
      state.nearby.forEach((offer) => {
        offer.isFavorite = false;
      });
      state.resetFavoriteRequestId = state.requestId;
      state.resetNearbyRequestId = state.nearbyRequestId;
      state.sync = createFavoriteSync();
      state.sessionRequestId = null;
      state.nearbySessionRequestId = null;
    });
  },
});
