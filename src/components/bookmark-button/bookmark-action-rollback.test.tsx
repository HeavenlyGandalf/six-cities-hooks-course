import {startTransition, useState} from 'react';
import {act, fireEvent, screen} from '@testing-library/react';
import {expect, it} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {login, logout} from '../../store/user/thunks';
import {fillOffers} from '../../store/offers/offers';
import {offers} from '../../mocks/offers';
import {fullOffers} from '../../mocks/offer';
import {authInfo} from '../../mocks/user';
import {renderWithRouter} from '../../mocks/render-with-router';
import {useAppSelector} from '../../hooks/use-app-store/use-app-store';
import BookmarkButton from './bookmark-button';

it.each([
  {retry: false, logoutPending: false},
  {retry: true, logoutPending: false},
  {retry: false, logoutPending: true},
])('keeps rollback/retry=$retry/logout=$logoutPending correct across a pending Action', async ({retry, logoutPending}) => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  store.dispatch(login.pending('auth', {email: '', password: ''}));
  store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
  store.dispatch(fillOffers([{...offers[0], isFavorite: false}]));
  let finishPost: (response: [number, object]) => void = () => {
    throw new Error('Favorite POST did not start');
  };
  mock.onPost().reply(() => new Promise((resolve) => {
    finishPost = resolve;
  }));
  let finishOther: () => void = () => {
    throw new Error('Other Action was not initialized');
  };
  const other = new Promise<void>((resolve) => {
    finishOther = resolve;
  });
  function Harness() {
    const [value, setValue] = useState(0);
    const offer = useAppSelector((state) => state.offers.offers[0]);
    return (
      <>
        <button
          type="button"
          onClick={() => {
            startTransition(async () => {
              setValue(1);
              await other;
              startTransition(() => {
                setValue(2);
              });
            });
          }}
        >Other action {value}
        </button>
        <BookmarkButton offerId={offer.id} isFavorite={offer.isFavorite} className="place-card__bookmark" />
      </>
    );
  }
  renderWithRouter(<Harness />, {store});
  fireEvent.click(screen.getByRole('button', {name: 'Other action 0'}));
  if (logoutPending) {
    act(() => {
      store.dispatch(logout.pending('logout', undefined));
    });
  }
  fireEvent.click(screen.getByRole('button', {name: 'Add to favorites'}));
  if (logoutPending) {
    const pressed = screen.getByRole('button', {name: /favorites/}).getAttribute('aria-pressed');
    await act(async () => {
      finishOther();
      await other;
    });
    expect(mock.history.post).toHaveLength(0);
    mock.restore();
    expect(pressed).toBe('false');
    return;
  }
  expect(screen.getByRole('button', {name: 'Remove from favorites'})).toHaveAttribute('aria-busy', 'true');
  await act(async () => {
    finishPost([500, {}]); await Promise.resolve();
  });
  const button = screen.getByRole('button', {name: /favorites/});
  const pressedAfterFailure = button.getAttribute('aria-pressed');
  const busyAfterFailure = button.getAttribute('aria-busy');
  if (retry) {
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    await act(async () => {
      finishPost([200, {...fullOffers[0], id: offers[0].id, isFavorite: true}]);
      await Promise.resolve();
    });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('aria-busy', 'false');
  }
  await act(async () => {
    finishOther(); await other;
  });
  mock.restore();
  expect(pressedAfterFailure).toBe('false');
  expect(busyAfterFailure).toBe('false');
  expect(button).toHaveAttribute('aria-pressed', String(retry));
  expect(button).toHaveAttribute('aria-busy', 'false');
});
