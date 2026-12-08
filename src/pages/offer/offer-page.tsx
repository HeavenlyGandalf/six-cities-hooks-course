import BookmarkButton from '../../components/bookmark-button/bookmark-button';
import {useEffect, useRef, type JSX} from 'react';
import {recordRecentlyViewed} from '../../store/recently-viewed/recently-viewed';
import {useParams} from 'react-router';
import Footer from '../../components/footer/footer';
import Header from '../../components/header/connected-header';
import Map from '../../components/map/map';
import OfferGallery from '../../components/offer-gallery/offer-gallery';
import OfferHost from '../../components/offer-host/offer-host';
import OfferReviews from '../../components/offer-reviews/offer-reviews';
import OffersList from '../../components/offers-list/offers-list';
import {AuthStatus, RequestStatus, CURRENCY_SIGN, NEARBY_COUNT, UiText} from '../../const';
import type {Offer, OfferPreview} from '../../types/offer';
import type {Review} from '../../types/review';
import type {UserProfile} from '../../types/user';
import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {useOfferLoader} from '../../hooks/use-offer-loader/use-offer-loader';
import {selectAuthStatus, selectUser} from '../../store/user/selectors';
import ErrorScreen from '../../components/error-screen/error-screen';
import Loader from '../../components/loader/loader';
import {capitalize, formatPageTitle, pluralize} from '../../utils/format';
import {getRatingWidth} from '../../utils/rating';
import NotFoundPage from '../not-found/not-found-page';

interface OfferContentProps {
  offer: Offer;
  nearOffers: OfferPreview[];
  reviews: Review[];
  user: UserProfile | null;
}

function OfferContent({offer, nearOffers, reviews, user}: OfferContentProps): JSX.Element {
  const dispatch = useAppDispatch();
  const recordedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (recordedIdRef.current === offer.id) {
      return;
    }
    recordedIdRef.current = offer.id;
    dispatch(recordRecentlyViewed(offer.id));
  }, [dispatch, offer.id]);
  const {title, type, price, isFavorite, isPremium, rating, description, bedrooms, goods, host, images, maxAdults} = offer;

  return (
    <div className="page">
      <title>{formatPageTitle(title)}</title>
      <Header />

      <main className="page__main offer">
        <div className="container">
          <OfferGallery images={images} title={title} />
        </div>

        <div className="container offer__layout">
          <div className="offer__head">
            {isPremium && <span className="badge offer__badge">{UiText.Premium}</span>}
            <h1 className="offer__title">{title}</h1>
            <div className="offer__rating">
              {/* Звёзды округлены, число выводится как пришло с сервера. */}
              <div className="rating rating--large" aria-hidden="true">
                <span className="rating__fill" style={{'--rating': getRatingWidth(rating)}} />
              </div>
              <span className="offer__rating-value">
                <span className="visually-hidden">{UiText.RatingPrefix} </span>{rating}
              </span>
            </div>
            <ul className="offer__features">
              <li className="offer__feature offer__feature--type">{capitalize(type)}</li>
              <li className="offer__feature offer__feature--bedrooms">
                {bedrooms} {pluralize(bedrooms, UiText.Bedroom, UiText.Bedrooms)}
              </li>
              <li className="offer__feature offer__feature--adults">
                {UiText.MaxAdultsPrefix} {maxAdults} {pluralize(maxAdults, UiText.Adult, UiText.Adults)}
              </li>
            </ul>
          </div>

          <aside className="offer__aside" aria-label={UiText.BookingLabel}>
            <div className="offer-summary">
              <p className="offer-summary__price"><b>{CURRENCY_SIGN}{price}</b> {UiText.PerNight}</p>
              <BookmarkButton offerId={offer.id} isFavorite={isFavorite} className="offer-summary__bookmark" />
            </div>
          </aside>

          <div className="offer__details">
            <section className="offer__section" aria-labelledby="goods-title">
              <h2 className="offer__section-title" id="goods-title">{UiText.GoodsTitle}</h2>
              <ul className="goods">
                {goods.map((item) => <li key={item} className="goods__item">{item}</li>)}
              </ul>
            </section>

            <section className="offer__section" aria-labelledby="host-title">
              <h2 className="offer__section-title" id="host-title">{UiText.HostTitle}</h2>
              <OfferHost host={host} description={description} />
            </section>

            <OfferReviews offerId={offer.id} reviews={reviews} user={user} />
          </div>
        </div>

        <section className="container offer__map" aria-label={UiText.NearMapLabel}>
          <Map city={offer.city} offers={[...nearOffers, offer]} activeOfferId={offer.id} />
        </section>

        <section className="container near-places" aria-labelledby="near-title">
          <h2 className="near-places__title" id="near-title">{UiText.NearPlacesTitle}</h2>
          <OffersList offers={nearOffers} transitionContext="nearby" className="places-grid near-places__list" />
        </section>
      </main>

      <Footer />
    </div>
  );
}

// Все три ответа должны принадлежать id из адреса; старое содержимое скрыто сразу.
function OfferPage(): JSX.Element {
  const {id} = useParams();
  const {status, offer, nearby, reviews, retry} = useOfferLoader(id);
  const user = useAppSelector(selectUser);
  const authStatus = useAppSelector(selectAuthStatus);
  if (!id || status === RequestStatus.NotFound) {
    return <NotFoundPage />;
  }
  if (status === RequestStatus.Error) {
    return <ErrorScreen onRetry={retry} />;
  }
  if (status !== RequestStatus.Success || !offer) {
    return <Loader />;
  }
  return <OfferContent key={id} offer={offer} nearOffers={nearby.slice(0, NEARBY_COUNT)} reviews={reviews} user={authStatus === AuthStatus.Auth ? user : null} />;
}

export default OfferPage;
