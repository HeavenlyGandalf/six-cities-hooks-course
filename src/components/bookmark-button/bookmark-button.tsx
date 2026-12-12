import {use, type JSX} from 'react';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import {useFetcher} from 'react-router';
import {UiText} from '../../const';
import {useOptimisticFavorite} from '../../hooks/use-optimistic-favorite/use-optimistic-favorite';

interface BookmarkButtonProps {offerId: string; isFavorite: boolean; className: string}
function BookmarkButton({offerId, isFavorite, className}: BookmarkButtonProps): JSX.Element {
  const fetcher = useFetcher();
  const router = use(NavigationRouterContext);
  const transport = () => {
    void fetcher.submit({intent: 'favorite', offerId, isFavorite: String(isFavorite)}, {method: 'post', action: '/mutations'});
  };
  const {isFavorite: value, isPending, toggle} = useOptimisticFavorite(offerId, isFavorite, router ? transport : undefined);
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
