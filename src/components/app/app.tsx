import SessionSync from '../session-sync/session-sync';
import RecentlyViewedSync from '../recently-viewed-sync/recently-viewed-sync';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import OfflineBanner from '../offline-banner/offline-banner';
import ToastRegion from '../toast-region/toast-region';
import {Provider} from 'react-redux';
import type {AppStore} from '../../store/store';
import {useMemo, type JSX} from 'react';
import {type DataRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {createTransitionRouter} from './transition-router';

interface AppProps {
  // Router создаётся снаружи: в main.tsx - браузерный, в тестах - createMemoryRouter.
  router: DataRouter;
  store: AppStore;
}

function App({router, store}: AppProps): JSX.Element {
  const transitionRouter = useMemo(() => createTransitionRouter(router), [router]);

  return (
    <Provider store={store}>
      <SessionSync router={router} />
      <RecentlyViewedSync />
      <div className="page app-shell">
        <OfflineBanner />
        <ToastRegion />
        <NavigationRouterContext value={router}>
          <RouterProvider router={transitionRouter} useTransitions={false} />
        </NavigationRouterContext>
      </div>
    </Provider>
  );
}

export default App;
