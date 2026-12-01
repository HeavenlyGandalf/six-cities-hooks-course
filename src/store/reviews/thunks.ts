import {createAsyncThunk} from '@reduxjs/toolkit';
import axios from 'axios';
import {APIRoute} from '../../const';
import type {Review} from '../../types/review';
import {apiFailure, type ApiThunkConfig} from '../offer/thunks';

export interface ReviewSubmission {offerId: string; comment: string; rating: number}
export const fetchReviews = createAsyncThunk<Review[], string, ApiThunkConfig>('reviews/fetch', async (id, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.get<Review[]>(`${APIRoute.Comments}/${id}`, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(apiFailure(error));
  }
});
export const postReview = createAsyncThunk<Review, ReviewSubmission, ApiThunkConfig>('reviews/post', async ({offerId, comment, rating}, {extra, signal, rejectWithValue}) => {
  try {
    return (await extra.post<Review>(`${APIRoute.Comments}/${offerId}`, {comment: comment.trim(), rating}, {signal})).data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    return rejectWithValue(apiFailure(error));
  }
});
