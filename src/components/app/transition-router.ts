import {addTransitionType, startTransition} from 'react';
import {NavigationType, type DataRouter} from 'react-router';
import {createHistoryTracker} from '../../utils/view-transition';

const POP_DELIVERY_DELAY_MS = 0;

export function createTransitionRouter(router: DataRouter): DataRouter {
  const subscribe: DataRouter['subscribe'] = (listener) => {
    let previousPath = router.state.location.pathname;
    let previousKey = router.state.location.key;
    const historyIndex = () => {
      const state: unknown = router.window?.history.state;
      return state && typeof state === 'object' && 'idx' in state && typeof state.idx === 'number' ? state.idx : undefined;
    };
    const track = createHistoryTracker(previousKey, historyIndex());
    let pendingPop: ReturnType<typeof setTimeout> | undefined;
    const cancelPendingPop = () => {
      clearTimeout(pendingPop);
      pendingPop = undefined;
    };
    const unsubscribe = router.subscribe((state, options) => {
      cancelPendingPop();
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
        const deliver = () => {
          pendingPop = undefined;
          startTransition(() => {
            addTransitionType(direction);
            listener(state, options);
          });
        };
        if (historyAction === NavigationType.Pop) {
          // React синхронно завершает transitions внутри popstate (eager transition).
          // Следующая задача выходит из native event, сохраняя анимацию и её направление.
          pendingPop = setTimeout(deliver, POP_DELIVERY_DELAY_MS);
        } else {
          deliver();
        }
      } else {
        listener(state, options);
      }
    });
    return () => {
      cancelPendingPop();
      unsubscribe();
    };
  };
  // Сохраняем живые getters роутера и идентичность его методов; меняется только подписка UI.
  return new Proxy(router, {
    get(target, property) {
      const value: unknown = property === 'subscribe' ? subscribe : Reflect.get(target, property, target);
      return value;
    },
  });
}
