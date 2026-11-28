import {Provider} from 'react-redux';
import type {AppStore} from '../../store/store';
import {addTransitionType, startTransition, useLayoutEffect, useState, type JSX} from 'react';
import type {DataRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';

import {createHistoryTracker} from '../../utils/view-transition';
import {PageTransitionContext} from './page-transition';

interface AppProps {
  // Router создаётся снаружи: в main.tsx - браузерный, в тестах - createMemoryRouter.
  router: DataRouter;
  store: AppStore;
}

function App({router, store}: AppProps): JSX.Element {
  const [navigation, setNavigation] = useState({key: router.state.location.key, isPath: false});
  useLayoutEffect(() => {
    let previousPath = router.state.location.pathname;
    let previousKey = router.state.location.key;
    const historyIndex = () => {
      const state: unknown = window.history.state;
      return state && typeof state === 'object' && 'idx' in state && typeof state.idx === 'number' ? state.idx : undefined;
    };
    const track = createHistoryTracker(previousKey, historyIndex());
    return router.subscribe(({location, historyAction}) => {
      if (previousKey === location.key) {
        return;
      }
      const direction = track(location.key, historyAction, historyIndex());
      const isPath = previousPath !== location.pathname;
      previousKey = location.key;
      previousPath = location.pathname;
      if (isPath) {
        // This update joins RouterProvider's transition, including POP navigation.
        startTransition(() => {
          addTransitionType(direction);
          setNavigation({key: location.key, isPath});
        });
      } else {
        setNavigation({key: location.key, isPath});
      }
    });
  }, [router]);
  return (
    <Provider store={store}>
      <PageTransitionContext value={navigation.isPath}>
        <RouterProvider router={router} />
      </PageTransitionContext>
    </Provider>
  );
}

export default App;
