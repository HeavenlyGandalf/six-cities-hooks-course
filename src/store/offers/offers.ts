import {createSlice, isAnyOf, type PayloadAction} from '@reduxjs/toolkit';
import {DEFAULT_CITY, NameSpace, RequestStatus, type CityName} from '../../const';
import {login} from '../user/thunks';
import {addFavoriteCases, createFavoriteSync, mergeFavoriteFlags, rememberFavoriteFetch, type FavoriteSync} from '../favorites/sync';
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
    builder.addCase(fetchOffers.pending, (state, action) => {
      rememberFavoriteFetch(state.sync, action.meta.requestId);
      state.status = RequestStatus.Loading;
      state.error = null;
      state.requestId = action.meta.requestId;
    })
      .addCase(fetchOffers.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) {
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
