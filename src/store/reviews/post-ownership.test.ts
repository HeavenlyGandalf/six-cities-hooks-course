import MockAdapter from 'axios-mock-adapter';
import {expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {reviews} from '../../mocks/reviews';
import {createStore} from '../store';
import {sessionEnded} from '../user/session';
import {fetchReviews, postReview} from './thunks';

const submission = {offerId: 'a', rating: 4, comment: 'a'.repeat(60)};
it('blocks duplicate POST after A → B → A and releases it for retry after failure', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let finish: ((response: [number]) => void) | undefined;
  mock.onPost('/comments/a').replyOnce(() => new Promise((resolve) => {
    finish = resolve;
  }));
  mock.onPost('/comments/a').reply(201, reviews[0]);
  const store = createStore(api);
  store.dispatch(fetchReviews.pending('get-a', 'a'));
  const first = store.dispatch(postReview(submission));
  store.dispatch(fetchReviews.pending('get-b', 'b'));
  store.dispatch(fetchReviews.pending('get-a2', 'a'));
  await store.dispatch(postReview(submission));
  expect(mock.history.post).toHaveLength(1);
  finish?.([500]);
  await first;
  await store.dispatch(postReview(submission));
  expect(mock.history.post).toHaveLength(2);
});

it('does not let an old session settlement release the new session operation', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onPost('/comments/a').reply(() => new Promise(() => { /* Held until abort. */ }));
  const store = createStore(api);
  store.dispatch(fetchReviews.pending('get-a', 'a'));
  store.dispatch(postReview.pending('old', submission));
  store.dispatch(sessionEnded());
  const current = store.dispatch(postReview(submission));
  store.dispatch(postReview.fulfilled(reviews[0], 'old', submission));
  const duplicate = store.dispatch(postReview(submission));
  expect(mock.history.post).toHaveLength(1);
  await duplicate;
  current.abort();
  await current;
  const retry = store.dispatch(postReview(submission));
  expect(mock.history.post).toHaveLength(2);
  retry.abort();
  await retry;
});
