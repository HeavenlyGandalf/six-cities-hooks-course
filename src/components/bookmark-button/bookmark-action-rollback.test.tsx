import {startTransition, useState} from 'react';
import {act, fireEvent, screen} from '@testing-library/react';
import {expect, it} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {login} from '../../store/user/thunks';
import {fillOffers} from '../../store/offers/offers';
import {offers} from '../../mocks/offers';
import {authInfo} from '../../mocks/user';
import {renderWithRouter} from '../../mocks/render-with-router';
import {useAppSelector} from '../../hooks/use-app-store/use-app-store';
import BookmarkButton from './bookmark-button';

it('shows favorite rollback while an unrelated React Action is still pending', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  store.dispatch(login.pending('auth', {email: '', password: ''}));
  store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
  store.dispatch(fillOffers([{...offers[0], isFavorite: false}]));
  let finishPost: (response: [number, object]) => void = () => {
    throw new Error('Favorite POST did not start');
  };
  mock.onPost().reply(() => new Promise((resolve) => {finishPost = resolve;}));
  let finishOther = () => {};
  const other = new Promise<void>((resolve) => {finishOther = resolve;});
  function Harness() {
    const [value, setValue] = useState(0);
    const offer = useAppSelector((state) => state.offers.offers[0]);
    return <>
      <button onClick={() => {
        startTransition(async () => {
          setValue(1);
          await other;
          startTransition(() => setValue(2));
        });
      }}>Other action {value}</button>
      <BookmarkButton offerId={offer.id} isFavorite={offer.isFavorite} className="place-card__bookmark" />
    </>;
  }
  renderWithRouter(<Harness />, {store});
  fireEvent.click(screen.getByRole('button', {name: 'Other action 0'}));
  fireEvent.click(screen.getByRole('button', {name: 'Add to favorites'}));
  expect(screen.getByRole('button', {name: 'Remove from favorites'})).toHaveAttribute('aria-busy', 'true');
  await act(async () => {finishPost([500, {}]); await Promise.resolve();});
  const pressedAfterFailure = screen.getByRole('button', {name: /favorites/}).getAttribute('aria-pressed');
  await act(async () => {finishOther(); await other;});
  mock.restore();
  expect(pressedAfterFailure).toBe('false');
});
