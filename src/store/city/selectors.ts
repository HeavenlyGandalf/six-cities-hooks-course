import type {RootState} from '../store';

export const selectCity = (state: RootState) => state.city.city;
