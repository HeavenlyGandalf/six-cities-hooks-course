import {Provider} from 'react-redux';
import {createStore, type AppStore} from '../store/store';
import {sessionEnded} from '../store/user/session';
import {fillOffers} from '../store/offers/offers';
import {offers} from './offers';
import {render, type RenderResult} from '@testing-library/react';
import type {ReactElement} from 'react';
import {createMemoryRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {AppRoute} from '../const';

interface RenderWithRouterOptions {
  // Адрес, с которого начинается история MemoryRouter.
  route?: string;
  store?: AppStore;
}

// Link и хуки роутера работают только внутри роутера, поэтому тесты компонентов рендерят их здесь.
export function renderWithRouter(ui: ReactElement, {route = AppRoute.Main, store}: RenderWithRouterOptions = {}): RenderResult {
  const appStore = store ?? createStore();
  if (!store) {
    appStore.dispatch(sessionEnded());
    appStore.dispatch(fillOffers(offers));
  }
  const router = createMemoryRouter([{path: '*', element: ui}], {initialEntries: [route]});
  return render(<Provider store={appStore}><RouterProvider router={router} /></Provider>);
}
