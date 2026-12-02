import {useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX} from 'react';
import {Link} from 'react-router';
import Footer from '../../components/footer/footer';
import Header from '../../components/header/connected-header';
import OffersList from '../../components/offers-list/offers-list';
import {AppRoute, PageTitle, RequestStatus, UiText} from '../../const';
import {fetchFavorites} from '../../store/favorites/thunks';
import {selectFavorites, selectFavoritesStatus} from '../../store/favorites/selectors';
import {formatPageTitle} from '../../utils/format';
import {groupByCity} from '../../utils/offers';
import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {selectFavoriteCount} from '../../store/offers/selectors';

function FavoritesPage(): JSX.Element {
  const favoriteCount = useAppSelector(selectFavoriteCount);
  const dispatch = useAppDispatch();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const removedButtonRef = useRef<HTMLButtonElement | null>(null);
  const favoriteOffers = useAppSelector(selectFavorites);
  const serverStatus = useAppSelector(selectFavoritesStatus);
  const [completedRequestId, setCompletedRequestId] = useState<string | null>(null);
  const status = completedRequestId === null ? RequestStatus.Loading : serverStatus;
  const requestRef = useRef<ReturnType<ReturnType<typeof fetchFavorites>> | null>(null);
  const load = useCallback(() => {
    requestRef.current?.abort();
    const request = dispatch(fetchFavorites());
    requestRef.current = request;
    void request.then((action) => {
      if (requestRef.current?.requestId === action.meta.requestId) {
        setCompletedRequestId(action.meta.requestId);
      }
    });
  }, [dispatch]);
  useEffect(() => {
    load();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [load]);
  useLayoutEffect(() => {
    if (removedButtonRef.current && !removedButtonRef.current.isConnected) {
      headingRef.current?.focus();
      removedButtonRef.current = null;
    }
  }, [favoriteOffers]);
  const groups = groupByCity(favoriteOffers);

  return (
    <div className="page">
      <title>{formatPageTitle(`${PageTitle.Favorites} (${String(favoriteCount)})`)}</title>
      <Header />

      <main className="page__main">
        <div
          className={`container favorites${status === RequestStatus.Success && favoriteOffers.length === 0 ? ' favorites--empty' : ''}`}
          onKeyDownCapture={(event) => {
            if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement && event.target.classList.contains('bookmark')) {
              removedButtonRef.current = event.target;
            }
          }}
        >
          {(status === RequestStatus.Idle || status === RequestStatus.Loading) && (
            <div className="loader" role="status"><span className="spinner" aria-hidden="true" />{UiText.Loading}</div>
          )}
          {status === RequestStatus.Error && (
            <div className="empty" role="alert">
              <h1 className="empty__title">{UiText.ServerErrorTitle}</h1>
              <p className="empty__text">{UiText.ServerErrorText}</p>
              <button className="button" type="button" onClick={load}>{UiText.TryAgain}</button>
            </div>
          )}
          {status === RequestStatus.Success && favoriteOffers.length === 0 && (
            <>
              <h1 className="visually-hidden">{UiText.FavoritesEmptyHeading}</h1>
              <section className="empty favorites__empty" aria-labelledby="favorites-empty-title">
                <img className="empty__image" src="/img/nothing-saved.svg" width="160" height="160" alt="" />
                <h2 className="empty__title" id="favorites-empty-title" tabIndex={-1} ref={headingRef}>{UiText.FavoritesEmpty}</h2>
                <p className="empty__text">{UiText.FavoritesEmptyText}</p>
                <Link className="button favorites__find" to={AppRoute.Main}>{UiText.FindAPlace}</Link>
              </section>
            </>
          )}
          {status === RequestStatus.Success && favoriteOffers.length > 0 && (
            <>
              <h1 className="favorites__title" tabIndex={-1} ref={headingRef}>{UiText.FavoritesTitle}</h1>
              <ul className="favorites__list">
                {groups.map(({city, offers: cityOffers}) => {
                  const titleId = `fav-${city.toLowerCase()}`;
                  return (
                    <li key={city} className="favorites__group">
                      <section className="favorites__city" aria-labelledby={titleId}>
                        <h2 className="favorites__city-title" id={titleId}>
                          <Link className="favorites__city-link" to={AppRoute.Main}>
                            <svg className="favorites__city-icon" aria-hidden="true"><use href="#icon-pin" /></svg>
                            {city}
                          </Link>
                        </h2>
                        <OffersList offers={cityOffers} transitionContext="favorites" className="favorites__places" variant="row" />
                      </section>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default FavoritesPage;
