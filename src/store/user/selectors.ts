import type {RootState} from '../store';
export const selectAuthStatus = (state: RootState) => state.user.authStatus;
export const selectUser = (state: RootState) => state.user.profile;
export const selectUserRequestStatus = (state: RootState) => state.user.status;
