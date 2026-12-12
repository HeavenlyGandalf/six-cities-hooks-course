import {describe, expect, it} from 'vitest';
import {AuthText, UiText} from '../../const';
import {createStore} from '../store';
import {login, logout} from '../user/thunks';
import {postReview} from '../reviews/thunks';
import {toggleFavorite} from '../favorites/thunks';
import {favoriteSettled} from '../favorites/intent';
import {removeNotification} from './notifications';

const credentials = {email: 'guest@example.com', password: 'abc1'};
const submission = {offerId: 'offer', rating: 4, comment: 'a'.repeat(60)};
const change = {offerId: 'offer', status: true};
const failure = {name: 'Error', message: 'Request failed'};

describe('store notifications', () => {
  it.each([
    {action: login.rejected(failure, 'login', credentials), message: AuthText.LoginError},
    {action: logout.rejected(failure, 'logout', undefined), message: AuthText.LogoutError},
    {action: postReview.rejected(failure, 'review', submission), message: UiText.ReviewSubmitError},
    {action: toggleFavorite.rejected(failure, 'favorite', change), message: UiText.FavoriteError},
  ])('shows the correct message for $action.type', ({action, message}) => {
    const store = createStore();
    if (logout.rejected.match(action)) {
      store.dispatch(logout.pending(action.meta.requestId, undefined));
    }
    if (postReview.rejected.match(action)) {
      store.dispatch(postReview.pending(action.meta.requestId, action.meta.arg));
    }
    store.dispatch(action);
    expect(store.getState().notifications).toEqual([{id: action.meta.requestId, message}]);
  });

  it('suppresses every aborted mutation, conditional toggles and coordinated toggle failures', () => {
    const store = createStore();
    const aborted = {name: 'AbortError', message: 'Aborted'};
    store.dispatch(login.rejected(aborted, 'login', credentials));
    store.dispatch(logout.rejected(aborted, 'logout', undefined));
    store.dispatch(postReview.rejected(aborted, 'review', submission));
    store.dispatch(toggleFavorite.rejected(aborted, 'favorite', change));
    store.dispatch(toggleFavorite.rejected({name: 'ConditionError', message: 'Condition rejected'}, 'blocked', change));
    store.dispatch(toggleFavorite.rejected(failure, 'coordinated', {...change, coordinated: true}));
    expect(store.getState().notifications).toEqual([]);
  });

  it('shows one settled failure after a coordinated rejection and keeps unrelated notifications on removal', () => {
    const store = createStore();
    store.dispatch(login.rejected(failure, 'login', credentials));
    store.dispatch(toggleFavorite.rejected(failure, 'request', {...change, coordinated: true}));
    store.dispatch(favoriteSettled({offerId: change.offerId, owner: 'owner', failed: true}));
    store.dispatch(favoriteSettled({offerId: 'other', owner: 'successful', failed: false}));
    expect(store.getState().notifications).toEqual([
      {id: 'login', message: AuthText.LoginError},
      {id: 'owner', message: UiText.FavoriteError},
    ]);
    store.dispatch(removeNotification('owner'));
    store.dispatch(removeNotification('missing'));
    expect(store.getState().notifications).toEqual([{id: 'login', message: AuthText.LoginError}]);
  });
});
