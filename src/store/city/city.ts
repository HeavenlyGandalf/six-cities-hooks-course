import {createSlice, type PayloadAction} from '@reduxjs/toolkit';
import {DEFAULT_CITY, type CityName} from '../../const';

export const citySlice = createSlice({
  name: 'city',
  initialState: {city: DEFAULT_CITY},
  reducers: {
    changeCity(state, action: PayloadAction<CityName>) {
      state.city = action.payload;
    },
  },
});

export const {changeCity} = citySlice.actions;
