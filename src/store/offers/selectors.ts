import {NameSpace} from '../../const';
import type {RootState} from '../store';

export const selectCity = (state: RootState) => state[NameSpace.Offers].city;
export const selectOffers = (state: RootState) => state[NameSpace.Offers].offers;

export const selectOffersStatus = (state: RootState) => state[NameSpace.Offers].status;
export const selectOffersError = (state: RootState) => state[NameSpace.Offers].error;

export const selectFavoriteCount = (state: RootState) => {
  const offers = selectOffers(state);
  const visibleIds = new Set(offers.map((offer) => offer.id));
  const absentFavorites = Object.entries(state.offers.sync.flags).filter(([id, flag]) => !visibleIds.has(id) && flag?.value).length;
  return offers.filter((offer) => offer.isFavorite).length + absentFavorites;
};
