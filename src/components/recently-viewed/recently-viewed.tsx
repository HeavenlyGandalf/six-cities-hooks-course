import {UiText} from '../../const';
import {useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {selectRecentlyViewedOffers} from '../../store/recently-viewed/selectors';
import OffersList from '../offers-list/offers-list';

function RecentlyViewed() {
  const offers = useAppSelector(selectRecentlyViewedOffers);
  if (offers.length === 0) {
    return null;
  }
  return (
    <section className="recent" aria-labelledby="recent-title">
      <h2 className="recent__title" id="recent-title">{UiText.RecentlyViewed}</h2>
      <OffersList offers={offers} transitionContext="recent" className="recent__list" />
    </section>
  );
}

export default RecentlyViewed;
