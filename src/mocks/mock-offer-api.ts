import MockAdapter from 'axios-mock-adapter';
import type {AxiosInstance} from 'axios';
import {APIRoute} from '../const';
import {fullOffers} from './offer';
import {offers} from './offers';
import {reviews} from './reviews';

// Отдельные ответы сервера: страница не получает данные из fixture напрямую.
export function mockOfferApi(api: AxiosInstance): MockAdapter {
  const mock = new MockAdapter(api);
  mock.onGet(new RegExp(`^${APIRoute.Offers}/[^/]+$`)).reply(({url}) => {
    const offer = fullOffers.find((item) => `${APIRoute.Offers}/${item.id}` === url);
    return offer ? [200, offer] : [404];
  });
  mock.onGet(new RegExp(`^${APIRoute.Offers}/[^/]+${APIRoute.Nearby}$`)).reply(({url}) =>
    [200, offers.filter((offer) => url !== `${APIRoute.Offers}/${offer.id}${APIRoute.Nearby}`)]);
  mock.onGet(new RegExp(`^${APIRoute.Comments}/[^/]+$`)).reply(200, reviews);
  return mock;
}
