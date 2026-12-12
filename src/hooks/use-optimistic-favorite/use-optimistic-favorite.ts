import {startTransition, useOptimistic} from 'react';
import {useNavigate} from 'react-router';
import {AppRoute, AuthStatus} from '../../const';
import {selectFavoritePending} from '../../store/favorites/selectors';
import type {FavoriteSync} from '../../store/favorites/sync';
import type {RootState} from '../../store/store';
import {requestFavoriteToggle} from '../../store/favorites/thunks';
import {useAppDispatch, useAppSelector} from '../use-app-store/use-app-store';

interface OptimisticFavorite {offerId: string; flag: FavoriteSync['flags'][string]; user: RootState['user']; value: boolean}
function rebaseFavorite(current: OptimisticFavorite, optimistic: OptimisticFavorite): OptimisticFavorite {
  return current.offerId === optimistic.offerId && current.flag === optimistic.flag && current.user === optimistic.user ? optimistic : current;
}

export function useOptimisticFavorite(offerId: string, isFavorite: boolean, transport?: () => void) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.user);
  const authenticated = user.authStatus === AuthStatus.Auth;
  const flag = useAppSelector((state) => state.favorites.sync.flags[offerId]);
  const loggingOut = useAppSelector((state) => Boolean(state.favorites.sync.logoutRequestId));
  const value = useAppSelector((state) => state.favorites.sync.intents[offerId]?.desired ?? (state.favorites.sync.pending[offerId] ? state.favorites.sync.flags[offerId]?.value ?? isFavorite : isFavorite));
  const isPending = useAppSelector((state) => selectFavoritePending(state, offerId));
  const [optimistic, setOptimistic] = useOptimistic({offerId, flag, user, value}, rebaseFavorite);
  const toggle = () => {
    if (!authenticated) {
      void navigate(AppRoute.Login);
      return;
    }
    if (loggingOut) {
      return;
    }
    startTransition(() => {
      setOptimistic({offerId, flag, user, value: !value});
      // Redux owns the shared queue; a local overlay must not outlive its latest intent.
      if (transport) {
        transport();
      } else {
        void dispatch(requestFavoriteToggle(offerId, isFavorite));
      }
    });
  };
  return {isFavorite: optimistic.value, isPending, toggle};
}
