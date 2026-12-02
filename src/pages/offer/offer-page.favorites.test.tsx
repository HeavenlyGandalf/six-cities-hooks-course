import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Route, Routes} from 'react-router';
import {describe, expect, it} from 'vitest';
import {AppRoute} from '../../const';
import {fullOffers} from '../../mocks/offer';
import {offers} from '../../mocks/offers';
import {authInfo} from '../../mocks/user';
import {mockOfferApi} from '../../mocks/mock-offer-api';
import {renderWithRouter} from '../../mocks/render-with-router';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {fillOffers} from '../../store/offers/offers';
import {login} from '../../store/user/thunks';
import OfferPage from './offer-page';

describe('OfferPage favorite wiring', () => {
  it.each(['detail', 'nearby'] as const)('optimistically toggles the correct %s id and rolls back a deferred POST failure', async (surface) => {
    const api = createAPI();
    const mock = mockOfferApi(api);
    const store = createStore(api);
    store.dispatch(login.pending('auth', {email: '', password: ''}));
    store.dispatch(login.fulfilled(authInfo, 'auth', {email: '', password: ''}));
    store.dispatch(fillOffers(offers));
    const target = surface === 'detail' ? offers[0] : offers[1];
    const status = target.isFavorite ? '0' : '1';
    let finish: (response: [number, object]) => void = () => {
      throw new Error('POST did not start');
    };
    mock.onPost(`/favorite/${target.id}/${status}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    renderWithRouter(
      <Routes><Route path={AppRoute.OfferPattern} element={<OfferPage />} /></Routes>,
      {route: `/offer/${fullOffers[0].id}`, store});
    await screen.findByRole('heading', {level: 1, name: fullOffers[0].title});
    const sidebar = screen.getByRole('complementary', {name: 'Booking'});
    const nearby = screen.getByRole('region', {name: 'Other places in the neighbourhood'});
    const nearbyLink = within(nearby).getByRole('link', {name: offers[1].title});
    const nearbyCard = nearbyLink.closest('article');
    if (!nearbyCard) {
      throw new Error('Nearby card is missing');
    }
    const sidebarButton = within(sidebar).getByRole('button');
    const nearbyButton = within(nearbyCard).getByRole('button');
    const button = surface === 'detail' ? sidebarButton : nearbyButton;
    const untouched = surface === 'detail' ? nearbyButton : sidebarButton;
    const untouchedFlag = untouched.getAttribute('aria-pressed');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', String(!target.isFavorite));
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(untouched).toHaveAttribute('aria-pressed', untouchedFlag);
    expect(untouched).toBeEnabled();
    expect(mock.history.post).toHaveLength(1);
    expect(mock.history.post[0].url).toBe(`/favorite/${target.id}/${status}`);
    expect(store.getState().offer.data?.isFavorite).toBe(surface === 'detail' ? !target.isFavorite : offers[0].isFavorite);
    expect(store.getState().offer.nearby.find((item) => item.id === offers[1].id)?.isFavorite).toBe(surface === 'nearby' ? !target.isFavorite : offers[1].isFavorite);
    finish([500, {}]);
    await waitFor(() => {
      expect(button).toBeEnabled();
      expect(button).toHaveAttribute('aria-busy', 'false');
      expect(button).toHaveAttribute('aria-pressed', String(target.isFavorite));
    });
    expect(untouched).toHaveAttribute('aria-pressed', untouchedFlag);
    expect(store.getState().notifications).toHaveLength(1);
  });
});
