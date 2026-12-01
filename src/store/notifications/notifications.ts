import {createSlice, isAnyOf, type PayloadAction} from '@reduxjs/toolkit';
import {AuthText} from '../../const';
import type {Notification} from '../../types/notification';
import {login, logout} from '../user/thunks';

export const notificationsSlice = createSlice({
  name: 'notifications', initialState: [] as Notification[],
  reducers: {removeNotification: (state, action: PayloadAction<string>) => state.filter((item) => item.id !== action.payload)},
  extraReducers: (builder) => {
    builder.addMatcher(isAnyOf(login.rejected, logout.rejected), (state, action) => {
      if (!action.meta.aborted) {
        state.push({id: action.meta.requestId, message: login.rejected.match(action) ? AuthText.LoginError : AuthText.LogoutError});
      }
    });
  },
});
export const {removeNotification} = notificationsSlice.actions;
