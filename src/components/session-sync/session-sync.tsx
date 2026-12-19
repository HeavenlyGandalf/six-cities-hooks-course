import {useEffect} from 'react';
import type {DataRouter} from 'react-router';
import {TOKEN_KEY} from '../../const';
import {useAppDispatch} from '../../hooks/use-app-store/use-app-store';
import {synchronizeSession} from '../../store/user/thunks';

export default function SessionSync({router}: {router: DataRouter}) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    let active = true;
    const synchronize = () => {
      void dispatch(synchronizeSession()).then((changed) => {
        if (active && changed) {
          void router.revalidate();
        }
      });
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === TOKEN_KEY || event.key === null)) {
        synchronize();
      }
    };
    window.addEventListener('storage', handleStorage);
    synchronize();
    return () => {
      active = false;
      window.removeEventListener('storage', handleStorage);
    };
  }, [dispatch, router]);
  return null;
}
