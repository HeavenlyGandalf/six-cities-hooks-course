import MockAdapter from 'axios-mock-adapter';
import {describe, expect, it} from 'vitest';
import {createAPI} from './api';
import {createStore} from '../store/store';
import {sendReview} from './review-api';
import {reviews} from '../mocks/reviews';

describe('sendReview Redux adapter', () => {
  it('posts a trimmed comment through the injected client', async () => {
    const api = createAPI();
    const mock = new MockAdapter(api);
    mock.onPost('/comments/1', {comment: 'Nice flat', rating: 4}).reply(201, reviews[0]);
    const store = createStore(api);
    await expect(sendReview('1', {rating: 4, text: ' Nice flat '}, store.dispatch)).resolves.toBeUndefined();
    expect(mock.history.post).toHaveLength(1);
  });

  it('rejects when the thunk rejects and creates the action toast', async () => {
    const api = createAPI();
    new MockAdapter(api).onPost('/comments/1').networkError();
    const store = createStore(api);
    await expect(sendReview('1', {rating: 4, text: 'Nice flat'}, store.dispatch)).rejects.toMatchObject({kind: 'network'});
    expect(store.getState().notifications).toHaveLength(1);
  });
});
