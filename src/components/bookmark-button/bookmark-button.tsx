import type {JSX} from 'react';
import {useNavigate} from 'react-router';
import {AppRoute, AuthStatus, UiText} from '../../const';
import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {selectFavoritePending} from '../../store/favorites/selectors';
import {toggleFavorite} from '../../store/favorites/thunks';

interface BookmarkButtonProps {offerId: string; isFavorite: boolean; className: string}
function BookmarkButton({offerId, isFavorite, className}: BookmarkButtonProps): JSX.Element {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const authStatus = useAppSelector((state) => state.user.authStatus);
  const pending = useAppSelector((state) => selectFavoritePending(state, offerId));
  return (
    <button
      className={`bookmark ${className}${isFavorite ? ' bookmark--active' : ''}`}
      type="button"
      aria-pressed={isFavorite}
      disabled={pending}
      onClick={() => {
        if (authStatus !== AuthStatus.Auth) {
          void navigate(AppRoute.Login);
          return;
        }
        void dispatch(toggleFavorite({offerId, status: !isFavorite}));
      }}
    >
      <svg aria-hidden="true"><use href="#icon-bookmark" /></svg>
      <span className="visually-hidden">{isFavorite ? UiText.RemoveFromFavorites : UiText.AddToFavorites}</span>
    </button>
  );
}
export default BookmarkButton;
