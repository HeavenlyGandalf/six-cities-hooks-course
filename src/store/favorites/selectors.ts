import {createSelector} from '@reduxjs/toolkit';
import {groupByCity} from '../../utils/offers';
import type {RootState} from '../store';
export const selectFavorites = createSelector([(state: RootState) => state.favorites.items], (items) => items.filter((item) => item.isFavorite));
export const selectFavoritesStatus = (state: RootState) => state.favorites.status;
export const selectFavoritePending = (state: RootState, id: string) => Boolean(state.favorites.sync.pending[id] ?? state.favorites.sync.intents[id]);

export const selectFavoriteGroups = createSelector([selectFavorites], groupByCity);
