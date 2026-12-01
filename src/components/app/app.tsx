import {Provider} from 'react-redux';
import type {AppStore} from '../../store/store';
import {addTransitionType, startTransition, useMemo, type JSX} from 'react';
import type {DataRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {createHistoryTracker} from '../../utils/view-transition';

interface AppProps {
  // Router создаётся снаружи: в main.tsx - браузерный, в тестах - createMemoryRouter.
  router: DataRouter;
  store: AppStore;
}

function App({router, store}: AppProps): JSX.Element {
  const transitionRouter = useMemo(() => {
    const subscribe: DataRouter['subscribe'] = (listener) => {
      let previousPath = router.state.location.pathname;
      let previousKey = router.state.location.key;
      const historyIndex = () => {
        const state: unknown = router.window?.history.state;
        return state && typeof state === 'object' && 'idx' in state && typeof state.idx === 'number' ? state.idx : undefined;
      };
      const track = createHistoryTracker(previousKey, historyIndex());
      return router.subscribe((state, options) => {
        const {location, historyAction} = state;
        if (previousKey === location.key) {
          listener(state, options);
          return;
        }
        const direction = track(location.key, historyAction, historyIndex());
        const isPath = previousPath !== location.pathname;
        previousKey = location.key;
        previousPath = location.pathname;
        if (isPath) {
          // Направление и обновление RouterProvider принадлежат одному переходу, включая POP.
          startTransition(() => {
            addTransitionType(direction);
            listener(state, options);
          });
        } else {
          listener(state, options);
        }
      });
    };
    // Сохраняем живые getters роутера и идентичность его методов; меняется только подписка UI.
    return new Proxy(router, {
      get(target, property) {
        const value: unknown = property === 'subscribe' ? subscribe : Reflect.get(target, property, target);
        return value;
      },
    });
  }, [router]);

  return <Provider store={store}><RouterProvider router={transitionRouter} useTransitions={false} /></Provider>;
}

export default App;
