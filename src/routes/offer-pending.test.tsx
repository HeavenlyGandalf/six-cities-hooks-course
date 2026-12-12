import {act, render, screen} from '@testing-library/react';
import {createMemoryRouter} from 'react-router';
import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import App from '../components/app/app';
import {createAppRoutes} from '../components/app/router';
import {createAPI} from '../services/api';
import {createStore} from '../store/store';
import {mockOfferApi} from '../mocks/mock-offer-api';
import {fullOffers} from '../mocks/offer';

const [offer, other] = fullOffers;
describe('production pending offer presentation', () => {
  it('has one accessible fixed indicator and blocks the retained content without a flow loader', async () => {
    const api = createAPI();
    const mock = mockOfferApi(api);
    const store = createStore(api);
    const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [`/offer/${offer.id}`]});
    render(<App router={router} store={store} />);
    await screen.findByRole('heading', {name: offer.title});
    let finish: ((response: [number, typeof other]) => void) | undefined;
    mock.onGet(`/offers/${other.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    let navigation: Promise<void> | undefined;
    await act(async () => {
      navigation = router.navigate(`/offer/${other.id}`);
      await Promise.resolve();
    });
    expect(screen.getAllByRole('status')).toHaveLength(1);
    const overlay = screen.getByRole('status').closest('.navigation-pending');
    expect(overlay).not.toBeNull();
    expect(document.querySelector('.navigation-content')).toHaveAttribute('inert');
    expect(document.querySelector('.navigation-content')).toHaveAttribute('aria-hidden', 'true');
    const css = readFileSync(new URL('../styles/view-transitions.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.navigation-pending\s*\{[^}]*position:\s*fixed/s);
    await act(async () => {
      finish?.([200, other]);
      await navigation;
    });
    expect(await screen.findByRole('heading', {name: other.title})).toBeInTheDocument();
  });
});
