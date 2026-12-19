import {use, useEffect, useRef, useState} from 'react';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';

export interface SubmissionOwner {
  active: boolean;
  cancelled: Promise<void>;
  cancel: () => void;
}

function createSubmissionOwner(): SubmissionOwner {
  let cancel: () => void = () => undefined;
  const cancelled = new Promise<void>((resolve) => {
    cancel = resolve;
  });
  return {active: true, cancelled, cancel};
}

export function useSubmissionOwner(offerId: string) {
  const router = use(NavigationRouterContext);
  const [initialOwner] = useState(createSubmissionOwner);
  const ownerRef = useRef(initialOwner);
  useEffect(() => {
    const owner = createSubmissionOwner();
    ownerRef.current = owner;
    const pathname = router?.state.location.pathname;
    // Ожидающий action и переход маршрута разделяют React transition. Завершаем
    // владение до commit навигации: иначе commit ожидал бы POST, а cleanup — commit.
    const unsubscribe = router?.subscribe(({location}) => {
      const currentOwner = ownerRef.current;
      if (location.pathname !== pathname) {
        currentOwner.active = false;
        currentOwner.cancel();
      } else if (!currentOwner.active) {
        // Быстрый уход и возврат могут произойти до размонтирования формы.
        ownerRef.current = createSubmissionOwner();
      }
    });
    return () => {
      unsubscribe?.();
      ownerRef.current.active = false;
      ownerRef.current.cancel();
    };
  }, [offerId, router]);
  return ownerRef;
}
