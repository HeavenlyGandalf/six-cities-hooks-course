import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {AuthStatus, RequestStatus} from '../../const';
import {selectAuthStatus, selectUser, selectUserRequestStatus} from '../../store/user/selectors';
import {selectFavoriteCount} from '../../store/offers/selectors';
import {logout} from '../../store/user/thunks';
import Header from './header';

export default function ConnectedHeader({isSignInCurrent = false}: {isSignInCurrent?: boolean}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const status = useAppSelector(selectAuthStatus);
  const pending = useAppSelector(selectUserRequestStatus) === RequestStatus.Loading;
  const count = useAppSelector(selectFavoriteCount);
  const signOut = () => {
    void dispatch(logout());
  };
  return (
    <Header
      user={user}
      favoriteCount={count}
      isSignInCurrent={isSignInCurrent}
      unknown={status === AuthStatus.Unknown}
      pending={pending}
      onLogout={signOut}
    />
  );
}
