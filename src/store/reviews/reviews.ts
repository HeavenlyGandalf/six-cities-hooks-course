import {createSlice, isAnyOf} from '@reduxjs/toolkit';
import {RequestStatus} from '../../const';
import type {Review} from '../../types/review';
import type {ApiError} from '../../types/api-error';
import {sessionEnded} from '../user/session';
import {login} from '../user/thunks';
import {fetchReviews, postReview} from './thunks';

interface ReviewsState {
  pendingPosts: Partial<Record<string, string>>;
  offerId: string | null;
  data: Review[];
  status: typeof RequestStatus[keyof typeof RequestStatus];
  error: ApiError | null;
  requestId: string | null;
  postRequestId: string | null;
  sessionRequestId: string | null;
  postSessionRequestId: string | null;
}
const initialState: ReviewsState = {pendingPosts: {}, offerId: null, data: [], status: RequestStatus.Idle, error: null,
  requestId: null, postRequestId: null, sessionRequestId: null, postSessionRequestId: null};
export const reviewsSlice = createSlice({
  name: 'reviews', initialState, reducers: {},
  extraReducers: (builder) => {
    builder.addCase(fetchReviews.pending, (state, action) => {
      if (state.offerId !== action.meta.arg) {
        Object.assign(state, {...initialState, pendingPosts: state.pendingPosts});
      }
      state.offerId = action.meta.arg;
      state.data = [];
      state.status = RequestStatus.Loading;
      state.error = null;
      state.requestId = action.meta.requestId;
      state.sessionRequestId = action.meta.requestId;
    }).addCase(fetchReviews.fulfilled, (state, action) => {
      if (state.offerId !== action.meta.arg || state.requestId !== action.meta.requestId) {
        return;
      }
      // fetch.pending clears data; rows accepted since then belong to owned POSTs.
      state.data = [...action.payload, ...state.data.filter((review) => !action.payload.some((item) => item.id === review.id))];
      state.status = RequestStatus.Success;
      state.requestId = null;
    }).addCase(fetchReviews.rejected, (state, action) => {
      if (state.offerId !== action.meta.arg || state.requestId !== action.meta.requestId) {
        return;
      }
      state.requestId = null;
      state.status = action.meta.aborted ? RequestStatus.Idle : RequestStatus.Error;
      state.error = action.meta.aborted ? null : action.payload ?? null;
    }).addCase(postReview.pending, (state, action) => {
      state.pendingPosts[action.meta.arg.offerId] = action.meta.requestId;
      if (state.offerId !== action.meta.arg.offerId) {
        return;
      }
      state.postRequestId = action.meta.requestId;
      state.postSessionRequestId = action.meta.requestId;
    }).addCase(postReview.fulfilled, (state, action) => {
      if (state.pendingPosts[action.meta.arg.offerId] !== action.meta.requestId) {
        return;
      }
      Reflect.deleteProperty(state.pendingPosts, action.meta.arg.offerId);
      if (state.offerId !== action.meta.arg.offerId) {
        return;
      }
      if (!state.data.some((review) => review.id === action.payload.id)) {
        state.data.push(action.payload);
      }
      state.postRequestId = null;
    }).addCase(postReview.rejected, (state, action) => {
      if (state.pendingPosts[action.meta.arg.offerId] !== action.meta.requestId) {
        return;
      }
      Reflect.deleteProperty(state.pendingPosts, action.meta.arg.offerId);
      if (state.offerId === action.meta.arg.offerId && state.postRequestId === action.meta.requestId) {
        state.postRequestId = null;
      }
    }).addMatcher(isAnyOf(sessionEnded, login.pending), (state) => {
      state.pendingPosts = {};
      state.sessionRequestId = null;
      state.postSessionRequestId = null;
      state.postRequestId = null;
    });
  },
});
