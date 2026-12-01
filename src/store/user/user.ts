import {createSlice, isAnyOf} from '@reduxjs/toolkit';
import {AuthStatus, RequestStatus, type AuthStatusValue} from '../../const';
import type {UserProfile} from '../../types/user';
import {checkAuth, login, logout} from './thunks';
import {sessionEnded} from './session';

interface UserState {
  authStatus: AuthStatusValue;
  profile: UserProfile | null;
  status: typeof RequestStatus[keyof typeof RequestStatus];
  requestId: string | null;
}
const initialState: UserState = {authStatus: AuthStatus.Unknown, profile: null, status: RequestStatus.Idle, requestId: null};
export const userSlice = createSlice({
  name: 'user', initialState, reducers: {},
  extraReducers: (builder) => {
    builder.addCase(sessionEnded, (state) => {
      state.authStatus = AuthStatus.NoAuth;
      state.profile = null;
      state.requestId = null;
      state.status = RequestStatus.Idle;
    }).addCase(logout.pending, (state) => {
      state.status = RequestStatus.Loading; state.requestId = null;
    })
      .addCase(logout.rejected, (state) => {
        state.status = RequestStatus.Error;
      })
      .addMatcher(isAnyOf(checkAuth.pending, login.pending), (state, action) => {
        state.requestId = action.meta.requestId;
        state.status = RequestStatus.Loading;
      }).addMatcher(isAnyOf(checkAuth.fulfilled, login.fulfilled), (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.profile = action.payload;
        state.authStatus = AuthStatus.Auth;
        state.status = RequestStatus.Success;
        state.requestId = null;
      }).addMatcher(isAnyOf(checkAuth.rejected, login.rejected), (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.requestId = null;
        state.status = action.meta.aborted ? RequestStatus.Idle : RequestStatus.Error;
        if (checkAuth.rejected.match(action)) {
          state.authStatus = AuthStatus.NoAuth;
        }
      });
  },
});
