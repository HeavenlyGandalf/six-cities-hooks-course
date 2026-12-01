import {useEffect, useState, type JSX} from 'react';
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
import {fetchOffer, fetchNearby} from '../../store/offer/thunks';
import {fetchReviews} from '../../store/reviews/thunks';
import {selectOfferState} from '../../store/offer/selectors';
import {selectReviewsState} from '../../store/reviews/selectors';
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
  const {title, type, price, isFavorite, isPremium, rating, description, bedrooms, goods, host, images, maxAdults} = offer;
  const bookmarkClassName = `bookmark offer-summary__bookmark${isFavorite ? ' bookmark--active' : ''}`;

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
              <button className={bookmarkClassName} type="button" aria-pressed={isFavorite}>
                <svg aria-hidden="true"><use href="#icon-bookmark" /></svg>
                <span className="visually-hidden">
                  {isFavorite ? UiText.RemoveFromFavorites : UiText.AddToFavorites}
                </span>
              </button>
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
  const dispatch = useAppDispatch();
  const offer = useAppSelector(selectOfferState);
  const reviews = useAppSelector(selectReviewsState);
  const user = useAppSelector(selectUser);
  const authStatus = useAppSelector(selectAuthStatus);
  const [attempt, setAttempt] = useState(0);
  // Store может ещё содержать успех прежнего mount с тем же id.
  const [loadRun, setLoadRun] = useState<{id: string; attempt: number} | null>(null);

  useEffect(() => {
    if (!id) {
      return undefined;
    }
    const requests = [dispatch(fetchOffer(id)), dispatch(fetchNearby(id)), dispatch(fetchReviews(id))];
    let active = true;
    void requests[0].then(() => {
      if (active) {
        setLoadRun({id, attempt});
      }
    });
    return () => {
      active = false;
      requests.forEach((request) => {
        request.abort();
      });
    };
  }, [dispatch, id, attempt]);

  if (!id) {
    return <NotFoundPage />;
  }
  if (loadRun?.id !== id || loadRun.attempt !== attempt) {
    return <Loader />;
  }
  const matchesId = offer.offerId === id && reviews.offerId === id;
  if (matchesId && offer.status === RequestStatus.NotFound) {
    return <NotFoundPage />;
  }
  if (!matchesId || offer.status === RequestStatus.Idle || offer.status === RequestStatus.Loading) {
    return <Loader />;
  }
  if ([offer.status, offer.nearbyStatus, reviews.status].includes(RequestStatus.Error)) {
    return (
      <ErrorScreen
        onRetry={() => {
          setAttempt((previous) => previous + 1);
        }}
      />
    );
  }
  if (!offer.data || [offer.status, offer.nearbyStatus, reviews.status].some((status) => status !== RequestStatus.Success)) {
    return <Loader />;
  }
  return <OfferContent key={id} offer={offer.data} nearOffers={offer.nearby.slice(0, NEARBY_COUNT)} reviews={reviews.data} user={authStatus === AuthStatus.Auth ? user : null} />;
}

export default OfferPage;
