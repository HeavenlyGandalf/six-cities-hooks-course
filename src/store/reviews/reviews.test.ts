import MockAdapter from 'axios-mock-adapter';
import {describe, expect, it} from 'vitest';
import {createAPI, setApiSessionToken} from '../../services/api';
import {createStore} from '../store';
import {reviews} from '../../mocks/reviews';
import {authInfo} from '../../mocks/user';
import {getToken, saveToken} from '../../services/token';
import {login} from '../user/thunks';
import {sessionEnded} from '../user/session';
import {fetchReviews, postReview} from './thunks';

const submission = {offerId: 'a', rating: 4, comment: 'a'.repeat(60)};
const unauthorized = {kind: 'unauthorized' as const, message: 'Expired'};
function setup() {
  const api = createAPI();
  return {api, store: createStore(api), mock: new MockAdapter(api)};
}
describe('reviews server state', () => {
  it('loads reviews and appends the single POST 201 response once', async () => {
    const {store, mock} = setup();
    mock.onGet('/comments/a').reply(200, reviews);
    const newReview = {...reviews[0], id: 'new'};
    mock.onPost('/comments/a', {comment: submission.comment, rating: 4}).reply(201, newReview);
    await store.dispatch(fetchReviews('a'));
    const post = store.dispatch(postReview(submission));
    expect(store.getState().reviews.postRequestId).toBe(post.requestId);
    await post;
    expect(store.getState().reviews.postRequestId).toBeNull();
    expect(store.getState().reviews.data).toEqual([...reviews, newReview]);
    await store.dispatch(postReview(submission));
    expect(store.getState().reviews.data.filter((item) => item.id === 'new')).toHaveLength(1);
  });

  it('clears previous reviews and ignores stale GETs for another or the same id', () => {
    const {store} = setup();
    store.dispatch(fetchReviews.pending('old-a', 'a'));
    store.dispatch(fetchReviews.fulfilled(reviews, 'old-a', 'a'));
    store.dispatch(fetchReviews.pending('old-b', 'b'));
    expect(store.getState().reviews.data).toEqual([]);
    store.dispatch(fetchReviews.pending('new-b', 'b'));
    store.dispatch(fetchReviews.fulfilled(reviews, 'old-a', 'a'));
    store.dispatch(fetchReviews.fulfilled(reviews, 'old-b', 'b'));
    store.dispatch(fetchReviews.rejected(null, 'old-b', 'b', unauthorized));
    expect(store.getState().reviews).toMatchObject({offerId: 'b', data: [], status: 'loading'});
    store.dispatch(fetchReviews.fulfilled(reviews, 'new-b', 'b'));
    expect(store.getState().reviews.data).toEqual(reviews);
  });

  it('never inserts a late POST into another offer, even after returning to the old id', () => {
    const {store} = setup();
    store.dispatch(fetchReviews.pending('get-a', 'a'));
    store.dispatch(postReview.pending('post-a', submission));
    store.dispatch(fetchReviews.pending('get-b', 'b'));
    store.dispatch(postReview.fulfilled(reviews[0], 'post-a', submission));
    expect(store.getState().reviews).toMatchObject({offerId: 'b', data: []});
    store.dispatch(fetchReviews.pending('get-a-2', 'a'));
    store.dispatch(postReview.fulfilled(reviews[0], 'post-a', submission));
    expect(store.getState().reviews.data).toEqual([]);
  });

  it.each([400, 401, 500, 'network'])('keeps existing reviews and notifies on POST %s', async (status) => {
    const {store, mock} = setup();
    store.dispatch(fetchReviews.pending('load', 'a'));
    store.dispatch(fetchReviews.fulfilled(reviews, 'load', 'a'));
    if (status === 'network') {
      mock.onPost('/comments/a').networkError();
    } else {
      mock.onPost('/comments/a').reply(Number(status));
    }
    const post = store.dispatch(postReview(submission));
    expect(store.getState().reviews.postRequestId).toBe(post.requestId);
    await post;
    expect(store.getState().reviews.postRequestId).toBeNull();
    expect(store.getState().reviews.data).toEqual(reviews);
    expect(store.getState().notifications).toHaveLength(1);
    expect(store.getState().reviews).not.toHaveProperty('postStatus');
  });

  it('GET failure and aborted GET/POST never produce toasts', async () => {
    const {store, mock} = setup();
    mock.onGet('/comments/a').networkError();
    await store.dispatch(fetchReviews('a'));
    expect(store.getState().reviews.status).toBe('error');
    mock.onGet('/comments/a').reply(() => new Promise(() => { /* Запрос остаётся в ожидании до abort. */ }));
    mock.onPost('/comments/a').reply(() => new Promise(() => { /* Запрос остаётся в ожидании до abort. */ }));
    const get = store.dispatch(fetchReviews('a'));
    get.abort();
    await get;
    expect(store.getState().reviews).toMatchObject({status: 'idle', error: null});
    store.dispatch(fetchReviews.pending('loaded', 'a'));
    store.dispatch(fetchReviews.fulfilled(reviews, 'loaded', 'a'));
    const post = store.dispatch(postReview(submission));
    expect(store.getState().reviews.postRequestId).toBe(post.requestId);
    post.abort();
    await post;
    expect(store.getState().reviews).toMatchObject({status: 'success', error: null, postRequestId: null, data: reviews});
    expect(store.getState().notifications).toEqual([]);
  });

  it('ignores 401 from old GET and POST after logout and a new login', () => {
    const {api, store} = setup();
    store.dispatch(fetchReviews.pending('old-get', 'a'));
    store.dispatch(postReview.pending('old-post', submission));
    store.dispatch(sessionEnded());
    const credentials = {email: authInfo.email, password: 'a1'};
    store.dispatch(login.pending('new-login', credentials));
    const {token: _token, ...profile} = authInfo;
    store.dispatch(login.fulfilled(profile, 'new-login', credentials));
    saveToken('new-token');
    setApiSessionToken(api, 'new-token');
    store.dispatch(fetchReviews.rejected(null, 'old-get', 'a', unauthorized));
    store.dispatch(postReview.rejected(null, 'old-post', submission, unauthorized));
    store.dispatch(postReview.fulfilled(reviews[0], 'old-post', submission));
    expect(store.getState().user.authStatus).toBe('auth');
    expect(getToken()).toBe('new-token');
    expect(store.getState().reviews.data).toEqual([]);
    store.dispatch(postReview.pending('current', submission));
    store.dispatch(postReview.rejected(null, 'current', submission, unauthorized));
    expect(store.getState().user.authStatus).toBe('no-auth');
  });
});
