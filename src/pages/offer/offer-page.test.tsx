import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter} from 'react-router';
import {render} from '@testing-library/react';
import App from '../../components/app/app';
import {createAppRoutes} from '../../components/app/router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {AppRoute, MAX_REVIEWS} from '../../const';
import {fullOffers} from '../../mocks/offer';
import {offers} from '../../mocks/offers';
import {reviews} from '../../mocks/reviews';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {mockOfferApi} from '../../mocks/mock-offer-api';
import {sessionEnded} from '../../store/user/session';
import {checkAuth} from '../../store/user/thunks';
import {authInfo} from '../../mocks/user';

const [offer, secondOffer] = fullOffers;

// useParams читает id только внутри маршрута с шаблоном /offer/:id.
async function renderOfferPage(id: string, signedIn = false) {
  const api = createAPI();
  mockOfferApi(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  if (signedIn) {
    const {token: _token, ...profile} = authInfo;
    store.dispatch(checkAuth.pending('auth', undefined));
    store.dispatch(checkAuth.fulfilled(profile, 'auth', undefined));
  }
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [`${AppRoute.Offer}/${id}`]});
  const rendered = render(<App router={router} store={store} />);
  await screen.findByRole('heading', {level: 1, name: id === 'unknown' ? '404 Not Found' : fullOffers.find((item) => item.id === id)?.title});
  return rendered;
}

describe('OfferPage', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('puts the offer title into the tab title in <head>', async () => {
    const {container} = await renderOfferPage(offer.id);

    expect(document.title).toContain(offer.title);
    // document.title берёт первый <title> во всём документе; проверяем, что React поднял его из body в head.
    expect(container.querySelector('title')).toBeNull();
    expect(document.head.querySelector('title')).toHaveTextContent(offer.title);
  });

  it('shows no more than 6 photos of 7', async () => {
    const {container} = await renderOfferPage(offer.id);

    expect(offer.images).toHaveLength(7);
    expect(container.querySelectorAll('.gallery__item')).toHaveLength(6);
  });

  it('shows title, Premium, capitalized type, bedrooms and adults', async () => {
    const {container} = await renderOfferPage(offer.id);

    expect(screen.getByRole('heading', {level: 1, name: offer.title})).toBeInTheDocument();
    expect(container.querySelector('.offer__badge')).toHaveTextContent('Premium');
    expect(container.querySelector('.offer__feature--type')).toHaveTextContent('Apartment');
    expect(container.querySelector('.offer__feature--bedrooms')).toHaveTextContent('3 Bedrooms');
    expect(container.querySelector('.offer__feature--adults')).toHaveTextContent('Max 4 adults');
  });

  it('shows rating as rounded stars and the exact number', async () => {
    const {container} = await renderOfferPage(offer.id);

    expect(container.querySelector('.offer__rating-value')).toHaveTextContent('Rating 3.1');
    expect(container.querySelector('.rating--large .rating__fill')).toHaveStyle({'--rating': '60%'});
  });

  it('shows price, goods and the Pro host', async () => {
    const {container} = await renderOfferPage(offer.id);

    const booking = screen.getByRole('complementary', {name: 'Booking'});
    expect(within(booking).getByText('€120', {exact: false})).toBeInTheDocument();
    expect(container.querySelectorAll('.goods__item')).toHaveLength(offer.goods.length);
    expect(container.querySelector('.host')).toHaveClass('host--pro');
    expect(screen.getByText('Pro')).toHaveClass('host__status');
  });

  it('shows reviews with the total count and a sign in invite for a guest', async () => {
    await renderOfferPage(offer.id);

    const section = screen.getByRole('region', {name: `Reviews · ${String(reviews.length)}`});
    // В моках больше MAX_REVIEWS отзывов, поэтому на странице виден лимит.
    expect(reviews.length).toBeGreaterThan(MAX_REVIEWS);
    expect(within(section).getAllByRole('listitem')).toHaveLength(MAX_REVIEWS);
    expect(within(section).getByRole('link', {name: 'Sign in'})).toHaveAttribute('href', '/login');
    expect(within(section).queryByRole('button', {name: 'Submit'})).not.toBeInTheDocument();
  });

  it('shows 3 nearby offers without the current one and reports an unavailable map without a key', async () => {
    vi.stubEnv('VITE_YANDEX_MAPS_KEY', '');
    await renderOfferPage(offer.id);

    const near = screen.getByRole('region', {name: 'Other places in the neighbourhood'});
    const cards = within(near).getAllByRole('article');
    expect(cards).toHaveLength(3);
    within(near).getAllByRole('link').forEach((link) => {
      expect(link).not.toHaveAttribute('href', `/offer/${offer.id}`);
    });
    const map = screen.getByRole('region', {name: 'Map of places nearby'});
    expect(await within(map).findByText('Map is unavailable')).toBeInTheDocument();
  });

  it('does not highlight a nearby card on hover or focus', async () => {
    const user = userEvent.setup();
    await renderOfferPage(offer.id);

    const near = screen.getByRole('region', {name: 'Other places in the neighbourhood'});
    const [firstCard] = within(near).getAllByRole('article');
    await user.hover(firstCard);
    const bookmark = within(firstCard).getByRole('button');
    bookmark.focus();

    expect(bookmark).toHaveFocus();
    expect(firstCard).not.toHaveClass('place-card--active');
    expect(near.querySelectorAll('.place-card--active')).toHaveLength(0);
  });

  it('shows the offer whose id is in the address', async () => {
    await renderOfferPage(secondOffer.id);

    expect(await screen.findByRole('heading', {level: 1, name: secondOffer.title})).toBeInTheDocument();
    expect(document.title).toBe(`Six Cities - ${secondOffer.title}`);
  });

  it('shows the 404 page for an unknown id', async () => {
    await renderOfferPage('unknown');

    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('404 Not Found');
    expect(document.title).toBe('Six Cities - 404');
  });

  it('opens a nearby offer by its card title without leaving the page', async () => {
    const user = userEvent.setup();
    await renderOfferPage(offer.id);

    const near = screen.getByRole('region', {name: 'Other places in the neighbourhood'});
    await user.click(within(near).getByRole('link', {name: secondOffer.title}));

    expect(await screen.findByRole('heading', {level: 1, name: secondOffer.title})).toBeInTheDocument();
    expect(document.title).toBe(`Six Cities - ${secondOffer.title}`);
  });

  it('shows the review form to a signed-in user', async () => {
    await renderOfferPage(offer.id, true);

    const section = screen.getByRole('region', {name: `Reviews · ${String(reviews.length)}`});
    expect(within(section).getByRole('heading', {level: 3, name: 'Your review'})).toBeInTheDocument();
    expect(within(section).getByRole('button', {name: 'Submit'})).toBeDisabled();
    expect(within(section).queryByRole('link', {name: 'Sign in'})).not.toBeInTheDocument();
  });

  it.each(offers.map((preview) => [preview.title, preview.id]))('has a full offer for the card %s', async (title, id) => {
    await renderOfferPage(id);

    expect(screen.getByRole('heading', {level: 1, name: title})).toBeInTheDocument();
  });
});
