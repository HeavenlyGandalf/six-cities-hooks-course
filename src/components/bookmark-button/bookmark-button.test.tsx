import MockAdapter from 'axios-mock-adapter';
import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useLocation} from 'react-router';
import {describe, expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {login} from '../../store/user/thunks';
import {sessionEnded} from '../../store/user/session';
import {fillOffers} from '../../store/offers/offers';
import {offers} from '../../mocks/offers';
import {fullOffers} from '../../mocks/offer';
import {authInfo} from '../../mocks/user';
import {renderWithRouter} from '../../mocks/render-with-router';
import {useAppSelector} from '../../hooks/use-app-store/use-app-store';
import BookmarkButton from './bookmark-button';

function Buttons() {
  const offer = useAppSelector((state) => state.offers.offers[0]);
  const location = useLocation();
  return (
    <>
      <span>{location.pathname}</span>
      <BookmarkButton offerId={offer.id} isFavorite={offer.isFavorite} className="place-card__bookmark" />
      <BookmarkButton offerId={offer.id} isFavorite={offer.isFavorite} className="offer-summary__bookmark" />
    </>
  );
}
function setup(authenticated = true) {
  const api = createAPI();
  const mock = new MockAdapter(api);
  const store = createStore(api);
  if (authenticated) {
    store.dispatch(login.pending('auth', {email: '', password: ''}));
    store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
  } else {
    store.dispatch(sessionEnded());
  }
  store.dispatch(fillOffers([{...offers[0], isFavorite: false}]));
  return {store, mock};
}
describe('shared bookmark button', () => {
  it('redirects guests to login without a POST', async () => {
    const {store, mock} = setup(false);
    renderWithRouter(<Buttons />, {store});
    await userEvent.click(screen.getAllByRole('button', {name: 'Add to favorites'})[0]);
    expect(screen.getByText('/login')).toBeInTheDocument();
    expect(mock.history.post).toEqual([]);
  });
  it('accepts a second busy button click and serializes the compensating removal', async () => {
    const {store, mock} = setup();
    let finish: (response: [number, object]) => void = () => {
      throw new Error('POST did not start');
    };
    mock.onPost(`/favorite/${offers[0].id}/1`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    let finishRemoval: (response: [number, object]) => void = () => {
      throw new Error('Removal did not start');
    };
    mock.onPost(`/favorite/${offers[0].id}/0`).reply(() => new Promise((resolve) => {
      finishRemoval = resolve;
    }));
    renderWithRouter(<Buttons />, {store});
    await userEvent.click(screen.getAllByRole('button')[0]);
    screen.getAllByRole('button', {name: 'Remove from favorites'}).forEach((button) => {
      expect(button).toBeEnabled();
      expect(button).toHaveAttribute('aria-busy', 'true');
      expect(button).toHaveAttribute('aria-pressed', 'true');
      expect(button).toHaveClass('bookmark--active');
    });
    await userEvent.click(screen.getAllByRole('button')[1]);
    for (const button of screen.getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-pressed', 'false');
      expect(button).toHaveAttribute('aria-busy', 'true');
      expect(button).not.toHaveClass('bookmark--active');
    }
    expect(mock.history.post).toHaveLength(1);
    finish([200, {...fullOffers[0], isFavorite: true}]);
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(2);
    });
    expect(mock.history.post[1].url).toBe(`/favorite/${offers[0].id}/0`);
    finishRemoval([200, {...fullOffers[0], isFavorite: false}]);
    await waitFor(() => {
      for (const button of screen.getAllByRole('button')) {
        expect(button).toHaveAttribute('aria-busy', 'false');
        expect(button).toHaveAttribute('aria-pressed', 'false');
        expect(button).not.toHaveClass('bookmark--active');
      }
    });
  });
  it('keeps a real action failure in global notifications after the component unmounts', async () => {
    const {store, mock} = setup();
    let finish: (response: [number, object]) => void = () => {
      throw new Error('POST did not start');
    };
    mock.onPost().reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const view = renderWithRouter(<Buttons />, {store});
    await userEvent.click(screen.getAllByRole('button')[0]);
    view.unmount();
    finish([500, {}]);
    await waitFor(() => {
      expect(store.getState().notifications).toHaveLength(1);
    });
    expect(store.getState().notifications[0].message).toBe('Could not add to favorites. Try again');
    expect(store.getState().offers.offers[0].isFavorite).toBe(false);
  });
});
