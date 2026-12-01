import {createSlice, isAnyOf, type PayloadAction} from '@reduxjs/toolkit';
import {postReview} from '../reviews/thunks';
import {UiText, AuthText} from '../../const';
import type {Notification} from '../../types/notification';
import {login, logout} from '../user/thunks';

export const notificationsSlice = createSlice({
  name: 'notifications', initialState: [] as Notification[],
  reducers: {removeNotification: (state, action: PayloadAction<string>) => state.filter((item) => item.id !== action.payload)},
  extraReducers: (builder) => {
    builder.addMatcher(isAnyOf(login.rejected, logout.rejected, postReview.rejected), (state, action) => {
      if (!action.meta.aborted) {
        let message: string = UiText.ReviewSubmitError;
        if (login.rejected.match(action)) {
          message = AuthText.LoginError;
        }
        if (logout.rejected.match(action)) {
          message = AuthText.LogoutError;
        }
        state.push({id: action.meta.requestId, message});
      }
    });
  },
});
export const {removeNotification} = notificationsSlice.actions;
