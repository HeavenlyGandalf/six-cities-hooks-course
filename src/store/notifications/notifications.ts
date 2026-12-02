import {createSlice, isAnyOf, type PayloadAction} from '@reduxjs/toolkit';
import {favoriteSettled} from '../favorites/intent';
import {toggleFavorite} from '../favorites/thunks';
import {postReview} from '../reviews/thunks';
import {UiText, AuthText} from '../../const';
import type {Notification} from '../../types/notification';
import {login, logout} from '../user/thunks';

export const notificationsSlice = createSlice({
  name: 'notifications', initialState: [] as Notification[],
  reducers: {removeNotification: (state, action: PayloadAction<string>) => state.filter((item) => item.id !== action.payload)},
  extraReducers: (builder) => {
    builder.addCase(favoriteSettled, (state, action) => {
      if (action.payload.failed) {
        state.push({id: action.payload.owner, message: UiText.FavoriteError});
      }
    });
    builder.addMatcher(isAnyOf(login.rejected, logout.rejected, postReview.rejected, toggleFavorite.rejected), (state, action) => {
      if (!action.meta.aborted && !(toggleFavorite.rejected.match(action) && (action.meta.condition || action.meta.arg.coordinated))) {
        let message: string = UiText.ReviewSubmitError;
        if (login.rejected.match(action)) {
          message = AuthText.LoginError;
        }
        if (logout.rejected.match(action)) {
          message = AuthText.LogoutError;
        }
        if (toggleFavorite.rejected.match(action)) {
          message = UiText.FavoriteError;
        }
        state.push({id: action.meta.requestId, message});
      }
    });
  },
});
export const {removeNotification} = notificationsSlice.actions;
