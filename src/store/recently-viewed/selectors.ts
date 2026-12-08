import {createSelector} from '@reduxjs/toolkit';
import type {RootState} from '../store';
import {selectOffers} from '../offers/selectors';

export const selectRecentlyViewedState = (state: RootState) => state.recentlyViewed;
export const selectRecentlyViewedOffers = createSelector(
  [selectRecentlyViewedState, selectOffers],
  ({ids}, offers) => ids.flatMap((id) => {
    const offer = offers.find((item) => item.id === id);
    return offer ? [offer] : [];
  }),
);
