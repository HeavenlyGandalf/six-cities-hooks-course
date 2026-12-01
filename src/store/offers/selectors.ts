import {NameSpace} from '../../const';
import type {RootState} from '../store';

export const selectCity = (state: RootState) => state[NameSpace.Offers].city;
export const selectOffers = (state: RootState) => state[NameSpace.Offers].offers;

export const selectOffersStatus = (state: RootState) => state[NameSpace.Offers].status;
export const selectOffersError = (state: RootState) => state[NameSpace.Offers].error;

export const selectFavoriteCount = (state: RootState) => selectOffers(state).filter((offer) => offer.isFavorite).length;
