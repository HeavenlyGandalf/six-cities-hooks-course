import type {RootState} from '../store';

export const selectCity = (state: RootState) => state.city.city;
export const selectCatalogSnapshot = (state: RootState, key: string) => state.city.catalogSnapshots[key];
export const selectScrollPosition = (state: RootState, key: string) => state.city.scrollPositions[key];
