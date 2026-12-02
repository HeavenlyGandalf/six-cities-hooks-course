import {type RouteObject} from 'react-router';
import ScrollManager from '../scroll-manager/scroll-manager';
import {AppRoute} from '../../const';
import PrivateRoute from '../../hocs/private-route/connected-route';
import FavoritesPage from '../../pages/favorites/favorites-page';
import LoginPage from '../../pages/login/login-page';
import MainPage from '../../pages/main/main-page';
import NotFoundPage from '../../pages/not-found/not-found-page';
import OfferPage from '../../pages/offer/offer-page';
import PageTransition from './page-transition';
import ErrorScreen from '../error-screen/error-screen';

// Таблица маршрутов. Функция, а не константа: с эпика 6 она примет store для loader и action (M8).
// Корневой маршрут: сброс прокрутки при переходе и общий errorElement; шапку страницы рисуют сами.
export function createAppRoutes(): RouteObject[] {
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
      children: [
        {
          index: true,
          element: <MainPage />,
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
        },
        {
          path: AppRoute.NotFound,
          element: <NotFoundPage />,
        },
      ],
    },
  ];
}
