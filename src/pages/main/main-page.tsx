import RecentlyViewed from '../../components/recently-viewed/recently-viewed';
import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {changeCity} from '../../store/city/city';
import {selectFilteredOffers, selectOffersStatus} from '../../store/offers/selectors';
import {selectCity} from '../../store/city/selectors';
import {fetchOffers} from '../../store/offers/api-actions';
import Loader from '../../components/loader/loader';
import ErrorScreen from '../../components/error-screen/error-screen';
import {CITY_CENTERS} from '../../mocks/cities';
import {addTransitionType, startTransition, ViewTransition, use, useEffect, useLayoutEffect, useRef, useState, type JSX} from 'react';
import {Link, NavigationType, useLocation, useNavigationType} from 'react-router';
import Footer from '../../components/footer/footer';
import Header from '../../components/header/connected-header';
import Map from '../../components/map/map';
import PagedCatalog from '../../components/paged-catalog/paged-catalog';
import SearchField from '../../components/search-field/search-field';
import SortMenu from '../../components/sort-menu/sort-menu';
import {useMediaQuery} from '../../hooks/use-media-query/use-media-query';
import {AppRoute, CITIES, PHONE_MEDIA_QUERY, RESET_SEARCH_NAVIGATION, RequestStatus, SortCode, UiText, UrlParam, ViewMode, type ViewModeValue} from '../../const';
import {formatPageTitle} from '../../utils/format';
import {useUrlState} from '../../hooks/use-url-state/use-url-state';
import {parseQuery, parseSort, parseSortCode, serializeSort} from '../../utils/url-state';

import {MainVisibilityContext} from '../../contexts/main-visibility-context';

import {cityDirection, transitionClasses, transitionName} from '../../utils/view-transition';

// На телефоне переключатель List/Map монтирует только выбранный вид (H12); id радио остались,
// чтобы стили вёрстки (:has(#view-map:checked) в pages/main.css) работали как раньше.
// Вид хранится и на планшете: при возврате на телефон выбор не сбрасывается.
function MainPage(): JSX.Element {
  const visible = use(MainVisibilityContext);
  const viewSwitchRef = useRef<HTMLDivElement | null>(null);
  const searchFocusedRef = useRef(false);
  const [activeOfferId, setActiveOfferId] = useState<string | null>(null);
  // searchText - что набрано в поле, searchQuery - строка, уже применённая к списку после задержки.
  const location = useLocation();
  const navigationType = useNavigationType();
  const [searchQuery, setSearchQuery] = useUrlState(UrlParam.Query, '', parseQuery);
  const [sortCode, setSortCode] = useUrlState(UrlParam.Sort, SortCode.Popular, parseSortCode);
  const sort = parseSort(sortCode);
  const applySearch = (query: string) => {
    if (query !== searchQuery) {
      setSearchQuery(query, {replace: true});
    }
  };
  const [searchText, setSearchText] = useState(searchQuery);
  const [previousLocationKey, setPreviousLocationKey] = useState(location.key);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [previousQuery, setPreviousQuery] = useState(searchQuery);
  if (previousLocationKey !== location.key) {
    setPreviousLocationKey(location.key);
    setPreviousQuery(searchQuery);
    // Сортировка сохраняет черновик; переход к другому q восстанавливает поле.
    if (navigationType === NavigationType.Pop || location.state === RESET_SEARCH_NAVIGATION || previousQuery !== searchQuery && searchText !== searchQuery) {
      setSearchText(searchQuery);
      setSearchResetKey(searchResetKey + 1);
    }
  }
  const [viewMode, setViewMode] = useState<ViewModeValue>(ViewMode.List);
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY);
  const isListShown = !isPhone || viewMode === ViewMode.List;
  const isMapShown = !isPhone || viewMode === ViewMode.Map;
  const dispatch = useAppDispatch();
  const selectedCity = useAppSelector(selectCity);
  // Redux is authoritative; only its displayed snapshot is scheduled as a transition.
  const [activeCity, setActiveCity] = useState(selectedCity);
  useEffect(() => {
    const direction = cityDirection(activeCity, selectedCity);
    if (direction) {
      startTransition(() => {
        addTransitionType(direction);
        setActiveCity(selectedCity);
      });
    }
  }, [activeCity, selectedCity]);
  const foundOffers = useAppSelector((state) => selectFilteredOffers(state, activeCity, searchQuery, sort));
  const status = useAppSelector(selectOffersStatus);
  const [previousCity, setPreviousCity] = useState(activeCity);
  if (previousCity !== activeCity) {
    setPreviousCity(activeCity);
    setActiveOfferId(null);
  }

  // Список пропадает и по клику «Map», и при сужении до телефона с выбранной картой.
  // Поле поиска размонтируется вместе со списком и отменяет ожидающий поиск,
  // поэтому набранный текст применяется сразу: после «List» поле и список совпадают.
  // Активная карточка сбрасывается: курсор больше не над списком, карта не должна подсвечивать маркер.
  // Подсветка сбрасывается при смене вида; запись URL выполняется после рендера.
  const [wasListShown, setWasListShown] = useState(isListShown);
  if (wasListShown !== isListShown) {
    setWasListShown(isListShown);
    if (!isListShown) {
      setActiveOfferId(null);
    }
  }
  const isEmpty = foundOffers.length === 0;
  const isSearchShown = isEmpty || isListShown;
  useEffect(() => {
    if (!isSearchShown && searchText !== searchQuery) {
      setSearchQuery(searchText, {replace: true});
    }
  }, [isSearchShown, searchText, searchQuery, setSearchQuery]);
  useLayoutEffect(() => {
    if (!isSearchShown && searchFocusedRef.current) {
      viewSwitchRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
      searchFocusedRef.current = false;
    }
  }, [isSearchShown]);

  if (status === RequestStatus.Idle || status === RequestStatus.Loading) {
    return <Loader />;
  }
  if (status === RequestStatus.Error) {
    return (
      <ErrorScreen
        onRetry={() => {
          void dispatch(fetchOffers());
        }}
      />
    );
  }

  return (
    <div className="page">
      {visible && <title>{formatPageTitle(activeCity)}</title>}
      <Header />

      <main className="page__main">
        <h1 className="visually-hidden">{UiText.CitiesHeading}</h1>
        <nav className="cities" aria-label={UiText.CitiesLabel}>
          <div className="container">
            <ul className="cities__list">
              {CITIES.map((city) => {
                const isActive = city === activeCity;
                return (
                  <li key={city}>
                    <Link
                      className={`cities__link${isActive ? ' cities__link--active' : ''}`}
                      to={{pathname: AppRoute.Main, search: location.search}}
                      onClick={(event) => {
                        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) {
                          return;
                        }
                        event.preventDefault();
                        dispatch(changeCity(city));
                      }}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {city}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        <p className="visually-hidden" aria-live="polite" aria-atomic="true">
          {isEmpty ? `${UiText.NoPlaces}: ${activeCity}` : `${String(foundOffers.length)} ${UiText.PlacesToStayIn} ${activeCity}`}
        </p>
        <ViewTransition name={visible ? transitionName('city', 'content', 'main') : 'none'} update={transitionClasses}>
          <div
            className={`container places-layout${isEmpty ? ' places-layout--empty' : ''}`}
            onFocusCapture={(event) => {
              searchFocusedRef.current = event.target instanceof HTMLInputElement && event.target.type === 'search';
            }}
          >
            {isPhone && !isEmpty && (
              <div className="view-switch" role="radiogroup" aria-label={UiText.ViewLabel} ref={viewSwitchRef}>
                <input
                  className="view-switch__input"
                  type="radio"
                  name="view"
                  id="view-list"
                  checked={viewMode === ViewMode.List}
                  onChange={() => {
                    setViewMode(ViewMode.List);
                  }}
                />
                <label className="view-switch__label" htmlFor="view-list">{UiText.ViewList}</label>
                <input
                  className="view-switch__input"
                  type="radio"
                  name="view"
                  id="view-map"
                  checked={viewMode === ViewMode.Map}
                  onChange={() => {
                    setViewMode(ViewMode.Map);
                  }}
                />
                <label className="view-switch__label" htmlFor="view-map">{UiText.ViewMap}</label>
              </div>
            )}

            {isEmpty ? (
              <div className="places-layout__map" aria-hidden="true">
                <div className="map-placeholder">
                  <img className="map-placeholder__image" src="/img/map-placeholder.svg" width="400" height="400" alt="" />
                </div>
              </div>
            ) : isMapShown && (
              <section className="places-layout__map" aria-label={UiText.MapLabel}>
                <Map city={CITY_CENTERS[activeCity]} offers={foundOffers} activeOfferId={activeOfferId} />
              </section>
            )}

            <PagedCatalog
              trailing={isListShown ? <RecentlyViewed /> : null}
              listKey={JSON.stringify([activeCity, sortCode, searchQuery])}
              offers={foundOffers}
              shown={isEmpty || isListShown}
              activeOfferId={activeOfferId}
              onCardHover={setActiveOfferId}
            >
              {(isEmpty || isListShown) && (
                <div className="places__head">
                  {!isEmpty && (
                    <h2 className="places__title">
                      {foundOffers.length} {UiText.PlacesToStayIn} {activeCity}
                    </h2>
                  )}
                  <div className="places__tools">
                    <SearchField key={searchResetKey} value={searchText} onValueChange={setSearchText} onSearch={applySearch} />
                    <SortMenu
                      sort={sort} onSortChange={(value) => {
                        setSortCode(serializeSort(value));
                      }}
                    />
                  </div>
                </div>
              )}

              {isEmpty ? (
                <div className="empty places__empty">
                  <img className="empty__image" src="/img/no-places.svg" width="160" height="160" alt="" />
                  <h2 className="empty__title" id="places-empty-title">{UiText.NoPlaces}</h2>
                  <p className="empty__text">{UiText.NoPlacesText} {activeCity}</p>
                </div>
              ) : null}
            </PagedCatalog>
          </div>
        </ViewTransition>
      </main>

      <Footer />
    </div>
  );
}

export default MainPage;
