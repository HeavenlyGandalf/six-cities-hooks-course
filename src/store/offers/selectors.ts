import {createSelector} from '@reduxjs/toolkit';
import type {CityName, SortOption} from '../../const';
import {filterByTitle, sortOffers} from '../../utils/offers';
import {NameSpace} from '../../const';
import type {RootState} from '../store';

export const selectOffers = (state: RootState) => state[NameSpace.Offers].offers;

export const selectOffersStatus = (state: RootState) => state[NameSpace.Offers].status;
export const selectOffersError = (state: RootState) => state[NameSpace.Offers].error;

export const selectFavoriteCount = createSelector(
  [selectOffers, (state: RootState) => state.offers.sync.flags],
  (offers, flags) => {
    const visibleIds = new Set(offers.map((offer) => offer.id));
    const absentFavorites = Object.entries(flags).filter(([id, flag]) => !visibleIds.has(id) && flag?.value).length;
    return offers.filter((offer) => offer.isFavorite).length + absentFavorites;
  },
);

// Explicit city preserves the displayed ViewTransition snapshot during a city change.
export const selectFilteredOffers = createSelector(
  [selectOffers,
    (_state: RootState, city: CityName) => city,
    (_state: RootState, _city: CityName, query: string) => query,
    (_state: RootState, _city: CityName, _query: string, sort: SortOption) => sort],
  (offers, city, query, sort) => sortOffers(filterByTitle(offers.filter((offer) => offer.city.name === city), query), sort),
);
