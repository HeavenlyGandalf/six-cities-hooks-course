import {act, render, screen, waitFor} from '@testing-library/react';
import {createMemoryRouter} from 'react-router';
import {describe, expect, it} from 'vitest';
import pendingCss from '../styles/view-transitions.css?raw';
import App from '../components/app/app';
import {createAppRoutes} from '../components/app/router';
import {createAPI} from '../services/api';
import {sessionEnded} from '../store/user/session';
import {createStore} from '../store/store';
import {mockOfferApi} from '../mocks/mock-offer-api';
import {fullOffers} from '../mocks/offer';

const [offer, other] = fullOffers;
describe('production pending offer presentation', () => {
  it('has one accessible fixed indicator and blocks the retained content without a flow loader', async () => {
    const api = createAPI();
    const mock = mockOfferApi(api);
    const store = createStore(api);
    store.dispatch(sessionEnded());
    const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [`/offer/${offer.id}`]});
    render(<App router={router} store={store} />);
    await screen.findByRole('heading', {name: offer.title});
    let finish: ((response: [number, typeof other]) => void) | undefined;
    mock.resetHandlers();
    mock.onGet(`/offers/${other.id}/nearby`).reply(200, []);
    mock.onGet(`/comments/${other.id}`).reply(200, []);
    mock.onGet(`/offers/${other.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    let navigation: Promise<void> | undefined;
    await act(async () => {
      navigation = router.navigate(`/offer/${other.id}`);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(router.state.navigation.state).toBe('loading');
    });
    await waitFor(() => {
      expect(document.querySelector('.navigation-pending')).not.toBeNull();
    });
    expect(screen.getAllByRole('status')).toHaveLength(1);
    const overlay = screen.getByRole('status').closest('.navigation-pending');
    expect(overlay).not.toBeNull();
    expect(document.querySelector('.navigation-content')).toHaveAttribute('inert');
    expect(document.querySelector('.navigation-content')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.navigation-content h1')).toHaveTextContent(offer.title);
    expect(pendingCss).toMatch(/\.navigation-pending\s*\{[^}]*position:\s*fixed/s);
    await act(async () => {
      finish?.([200, other]);
      await navigation;
    });
    expect(await screen.findByRole('heading', {name: other.title})).toBeInTheDocument();
  });
});
