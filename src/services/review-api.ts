import type {AppDispatch} from '../store/store';
import {postReview} from '../store/reviews/thunks';

export interface ReviewToSend {
  rating: number;
  text: string;
}

export async function sendReview(offerId: string, review: ReviewToSend, dispatch: AppDispatch): Promise<void> {
  await dispatch(postReview({offerId, comment: review.text, rating: review.rating})).unwrap();
}
