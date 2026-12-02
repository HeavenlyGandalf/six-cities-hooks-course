import {startTransition, useOptimistic} from 'react';
import {useNavigate} from 'react-router';
import {AppRoute, AuthStatus} from '../../const';
import {selectFavoritePending} from '../../store/favorites/selectors';
import {requestFavoriteToggle} from '../../store/favorites/thunks';
import {useAppDispatch, useAppSelector} from '../use-app-store/use-app-store';

export function useOptimisticFavorite(offerId: string, isFavorite: boolean) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const authenticated = useAppSelector((state) => state.user.authStatus === AuthStatus.Auth);
  const value = useAppSelector((state) => state.favorites.sync.intents[offerId]?.desired ?? (state.favorites.sync.pending[offerId] ? state.favorites.sync.flags[offerId]?.value ?? isFavorite : isFavorite));
  const isPending = useAppSelector((state) => selectFavoritePending(state, offerId));
  const [optimisticValue, setOptimisticValue] = useOptimistic(value);
  const toggle = () => {
    if (!authenticated) {
      void navigate(AppRoute.Login);
      return;
    }
    startTransition(() => {
      setOptimisticValue(!value);
      // Redux owns the shared queue; a local overlay must not outlive its latest intent.
      void dispatch(requestFavoriteToggle(offerId, isFavorite));
    });
  };
  return {isFavorite: optimisticValue, isPending, toggle};
}
