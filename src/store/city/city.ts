import {createSlice, type PayloadAction} from '@reduxjs/toolkit';
import {DEFAULT_CITY, type CityName} from '../../const';

export interface CatalogSnapshot {
  listKey: string;
  ids: string[];
  pageCount: number;
  scrollY: number;
}

interface CityState {
  city: CityName;
  catalogSnapshots: Record<string, CatalogSnapshot | undefined>;
  scrollPositions: Record<string, number | undefined>;
}

const initialState: CityState = {city: DEFAULT_CITY, catalogSnapshots: {}, scrollPositions: {}};

export const citySlice = createSlice({
  name: 'city',
  initialState,
  reducers: {
    changeCity(state, action: PayloadAction<CityName>) {
      state.city = action.payload;
    },
    saveCatalogSnapshot(state, action: PayloadAction<{key: string; snapshot: CatalogSnapshot}>) {
      state.catalogSnapshots[action.payload.key] = action.payload.snapshot;
    },
    clearCatalogSnapshot(state, action: PayloadAction<string>) {
      state.catalogSnapshots[action.payload] = undefined;
    },
    saveScrollPosition(state, action: PayloadAction<{key: string; scrollY: number}>) {
      state.scrollPositions[action.payload.key] = action.payload.scrollY;
    },
  },
});

export const {changeCity, saveCatalogSnapshot, clearCatalogSnapshot, saveScrollPosition} = citySlice.actions;
