import type {RootState} from '../store';
export const selectReviewsState = (state: RootState) => state.reviews;

export const selectReviewPending = (state: RootState, offerId: string) => Boolean(state.reviews.pendingPosts[offerId]);
