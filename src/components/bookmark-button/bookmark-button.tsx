import type {JSX} from 'react';
import {UiText} from '../../const';
import {useOptimisticFavorite} from '../../hooks/use-optimistic-favorite/use-optimistic-favorite';

interface BookmarkButtonProps {offerId: string; isFavorite: boolean; className: string}
function BookmarkButton({offerId, isFavorite, className}: BookmarkButtonProps): JSX.Element {
  const {isFavorite: value, isPending, toggle} = useOptimisticFavorite(offerId, isFavorite);
  return (
    <button
      className={`bookmark ${className}${value ? ' bookmark--active' : ''}`}
      type="button"
      aria-pressed={value}
      aria-busy={isPending}
      onClick={toggle}
    >
      <svg aria-hidden="true"><use href="#icon-bookmark" /></svg>
      <span className="visually-hidden">{value ? UiText.RemoveFromFavorites : UiText.AddToFavorites}</span>
    </button>
  );
}
export default BookmarkButton;
