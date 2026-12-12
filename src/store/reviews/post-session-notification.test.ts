import {expect, it} from 'vitest';
import {reviews} from '../../mocks/reviews';
import {UiText} from '../../const';
import {createStore} from '../store';
import {sessionEnded} from '../user/session';
import {fetchReviews, postReview} from './thunks';

const submission = {offerId: 'a', rating: 4, comment: 'a'.repeat(60)};
const failure = {name: 'Error', message: 'Server unavailable'};
it('suppresses old session POST errors and retains current session errors after navigation', () => {
  const store = createStore();
  store.dispatch(fetchReviews.pending('get-a', 'a'));
  store.dispatch(postReview.pending('old', submission));
  store.dispatch(sessionEnded());
  store.dispatch(postReview.pending('current', submission));
  store.dispatch(fetchReviews.pending('get-b', 'b'));
  store.dispatch(postReview.rejected(failure, 'old', submission));
  expect(store.getState().notifications).toEqual([]);
  store.dispatch(postReview.rejected(failure, 'current', submission));
  expect(store.getState().notifications).toEqual([{id: 'current', message: UiText.ReviewSubmitError}]);
});

it('retains an owned POST accepted while the returned offer GET is still pending', () => {
  const store = createStore();
  store.dispatch(fetchReviews.pending('first-a', 'a'));
  store.dispatch(postReview.pending('post-a', submission));
  store.dispatch(fetchReviews.pending('get-b', 'b'));
  store.dispatch(fetchReviews.pending('return-a', 'a'));
  store.dispatch(postReview.fulfilled(reviews[0], 'post-a', submission));
  expect(store.getState().reviews.data).toEqual([reviews[0]]);
  store.dispatch(fetchReviews.fulfilled([], 'return-a', 'a'));
  expect(store.getState().reviews.data).toEqual([reviews[0]]);
});
