import {type RouteObject} from 'react-router';
import ScrollManager from '../scroll-manager/scroll-manager';
import {AppRoute} from '../../const';
import PrivateRoute from '../../hocs/private-route/connected-route';
import FavoritesPage from '../../pages/favorites/favorites-page';
import LoginPage from '../../pages/login/login-page';
import NotFoundPage from '../../pages/not-found/not-found-page';
import OfferPage from '../../pages/offer/offer-page';
import PageTransition from './page-transition';
import ErrorScreen from '../error-screen/error-screen';

import type {AppStore} from '../../store/store';
import {createOfferAction, createOfferLoader} from '../../routes/offer-route';
import OfferRouteError from '../offer-route-error/offer-route-error';
import Loader from '../loader/loader';

// Таблица маршрутов. Функция, а не константа: с эпика 6 она примет store для loader и action (M8).
// Корневой маршрут: сброс прокрутки при переходе и общий errorElement; шапку страницы рисуют сами.
export function createAppRoutes(store: AppStore): RouteObject[] {
  return [
    {
      path: AppRoute.Main,
      element: (
        <>
          <ScrollManager />
          <PageTransition />
        </>
      ),
      errorElement: <ErrorScreen />,
      hydrateFallbackElement: <Loader />,
      children: [
        {path: '/mutations', action: createOfferAction(store), element: <NotFoundPage />},
        {
          index: true,
          element: null,
        },
        {
          path: AppRoute.Login,
          element: (
            <PrivateRoute mode="guest">
              <LoginPage />
            </PrivateRoute>
          ),
        },
        {
          path: AppRoute.Favorites,
          element: (
            <PrivateRoute mode="private">
              <FavoritesPage />
            </PrivateRoute>
          ),
        },
        {
          path: AppRoute.OfferPattern,
          element: <OfferPage />,
          loader: createOfferLoader(store),
          errorElement: <OfferRouteError />,
          shouldRevalidate: ({formMethod, defaultShouldRevalidate}) => formMethod ? false : defaultShouldRevalidate,
        },
        {
          path: AppRoute.NotFound,
          element: <NotFoundPage />,
        },
      ],
    },
  ];
}
