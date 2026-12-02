import {createSlice, isAnyOf, type PayloadAction} from '@reduxjs/toolkit';
import {DEFAULT_CITY, NameSpace, RequestStatus, type CityName} from '../../const';
import {login} from '../user/thunks';
import {addFavoriteCases, createFavoriteSync, forgetFavoriteFetch, mergeFavoriteFlags, rememberFavoriteFetch, type FavoriteSync} from '../favorites/sync';
import {fetchFavorites} from '../favorites/thunks';
import {sessionEnded} from '../user/session';
import {fetchOffers} from './api-actions';
import type {ApiError} from '../../types/api-error';
import type {OfferPreview} from '../../types/offer';

interface OffersState {
  sync: FavoriteSync;
  city: CityName;
  offers: OfferPreview[];
  status: typeof RequestStatus[keyof typeof RequestStatus];
  error: ApiError | null;
  requestId: string | null;
  resetFavoriteRequestId: string | null;
}

const initialState: OffersState = {sync: createFavoriteSync(), city: DEFAULT_CITY, offers: [], status: RequestStatus.Idle, error: null, requestId: null, resetFavoriteRequestId: null};

export const offersSlice = createSlice({
  name: NameSpace.Offers,
  initialState,
  reducers: {
    changeCity(state, action: PayloadAction<CityName>) {
      state.city = action.payload;
    },
    fillOffers(state, action: PayloadAction<OfferPreview[]>) {
      state.offers = action.payload;
      state.status = RequestStatus.Success;
      state.error = null;
      state.requestId = null;
      state.resetFavoriteRequestId = null;
    },
  },
  extraReducers: (builder) => {
    addFavoriteCases(builder, (state) => state.offers);
    builder.addCase(fetchFavorites.pending, (state, action) => {
      if (state.sync.favoriteRequestId) {
        forgetFavoriteFetch(state.sync, state.sync.favoriteRequestId);
      }
      state.sync.favoriteRequestId = action.meta.requestId;
      rememberFavoriteFetch(state.sync, action.meta.requestId);
    }).addCase(fetchFavorites.fulfilled, (state, action) => {
      if (state.sync.favoriteRequestId !== action.meta.requestId) {
        forgetFavoriteFetch(state.sync, action.meta.requestId);
        return;
      }
      const revision = state.sync.snapshots[action.meta.requestId] ?? state.sync.revision;
      forgetFavoriteFetch(state.sync, action.meta.requestId);
      const membership = new Set(action.payload.map((offer) => offer.id));
      const ids = new Set([...state.offers.map((offer) => offer.id), ...Object.keys(state.sync.flags), ...membership]);
      const nextRevision = ++state.sync.revision;
      ids.forEach((id) => {
        const flag = state.sync.flags[id];
        if (!state.sync.pending[id] && !state.sync.intents[id] && (!flag || flag.revision <= revision)) {
          state.sync.flags[id] = {value: membership.has(id), revision: nextRevision};
        }
      });
      state.offers.forEach((offer) => {
        offer.isFavorite = state.sync.flags[offer.id]?.value ?? offer.isFavorite;
      });
      state.sync.favoriteRequestId = null;
    }).addCase(fetchFavorites.rejected, (state, action) => {
      forgetFavoriteFetch(state.sync, action.meta.requestId);
      if (state.sync.favoriteRequestId === action.meta.requestId) {
        state.sync.favoriteRequestId = null;
      }
    });
    builder.addCase(fetchOffers.pending, (state, action) => {
      if (state.requestId) {
        forgetFavoriteFetch(state.sync, state.requestId);
      }
      rememberFavoriteFetch(state.sync, action.meta.requestId);
      state.status = RequestStatus.Loading;
      state.error = null;
      state.requestId = action.meta.requestId;
    })
      .addCase(fetchOffers.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          forgetFavoriteFetch(state.sync, action.meta.requestId);
          return;
        }
        state.offers = mergeFavoriteFlags(state.sync, action.payload, action.meta.requestId);
        if (state.resetFavoriteRequestId === action.meta.requestId) {
          state.offers = action.payload.map((offer) => ({...offer, isFavorite: false}));
        }
        state.resetFavoriteRequestId = null;
        state.status = RequestStatus.Success;
        state.requestId = null;
      })
      .addCase(fetchOffers.rejected, (state, action) => {
        forgetFavoriteFetch(state.sync, action.meta.requestId);
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.requestId = null;
        if (action.meta.aborted) {
          state.status = RequestStatus.Idle;
          return;
        }
        state.status = RequestStatus.Error;
        state.error = action.payload ?? {kind: 'unknown', message: action.error.message ?? 'Unknown error'};
      }).addMatcher(isAnyOf(sessionEnded, login.pending), (state) => {
        state.offers.forEach((offer) => {
          offer.isFavorite = false;
        });
        state.resetFavoriteRequestId = state.requestId;
        state.sync = createFavoriteSync();
      });
  },
});

export const {changeCity, fillOffers} = offersSlice.actions;
