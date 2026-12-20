import type {YMap, YMapMarker} from '@yandex/ymaps3-types';
import {useEffect, useEffectEvent, useRef, useState, type RefObject} from 'react';
import {loadYandexMaps} from '../../services/yandex-maps';
import type {City, OfferPreview} from '../../types/offer';
import {toLngLat} from '../../utils/map';

export type MapOffer = Pick<OfferPreview, 'id' | 'location'>;
interface MarkerEntry {marker: YMapMarker; element: HTMLElement}
type MapState = {status: 'loading' | 'error'} | {status: 'ready'; map: YMap};

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function createPin(): HTMLElement {
  const element = document.createElement('span');
  element.className = 'map__pin';
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NAMESPACE, 'use');
  use.setAttribute('href', '#icon-pin');
  svg.append(use);
  element.append(svg);
  return element;
}

export function useYandexMap(
  containerRef: RefObject<HTMLElement | null>,
  city: City,
  offers: readonly MapOffer[],
  activeOfferId: string | null,
): MapState['status'] {
  const currentLocation = useEffectEvent(() => city.location);
  const liveMapRef = useRef<YMap | null>(null);
  const markersRef = useRef(new Map<string, MarkerEntry>());
  const activeMarkerRef = useRef<MarkerEntry | null>(null);
  const [state, setState] = useState<MapState>({status: 'loading'});
  const {longitude, latitude, zoom} = city.location;

  useEffect(() => {
    let cancelled = false;
    void loadYandexMaps().then((api) => {
      if (cancelled || !containerRef.current) {
        return;
      }
      const location = currentLocation();
      const map = new api.YMap(containerRef.current, {location: {center: toLngLat(location), zoom: location.zoom}});
      liveMapRef.current = map;
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- SDK entity subclasses are structurally compatible with YMapEntity; these are real SDK constructor instances, not object-shaped substitutes.
      map.addChild(new api.YMapDefaultSchemeLayer({}));
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- SDK entity subclasses are structurally compatible with YMapEntity; these are real SDK constructor instances, not object-shaped substitutes.
      map.addChild(new api.YMapDefaultFeaturesLayer({}));
      setState({status: 'ready', map});
    }).catch(() => {
      if (!cancelled) {
        liveMapRef.current?.destroy();
        liveMapRef.current = null;
        setState({status: 'error'});
      }
    });
    return () => {
      cancelled = true;
      liveMapRef.current?.destroy();
      liveMapRef.current = null;
    };
  }, [containerRef]);

  useEffect(() => {
    if (state.status === 'ready' && liveMapRef.current === state.map) {
      state.map.update({location: {center: toLngLat({longitude, latitude}), zoom}});
    }
  }, [state, longitude, latitude, zoom]);

  useEffect(() => {
    if (state.status !== 'ready' || liveMapRef.current !== state.map) {
      return undefined;
    }
    const {map} = state;
    const markerEntries = markersRef.current;
    const markers = offers.map(({id, location}) => {
      const element = createPin();
      const marker = new ymaps3.YMapMarker({coordinates: toLngLat(location), zIndex: 0}, element);
      markerEntries.set(id, {marker, element});
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- SDK entity subclasses are structurally compatible with YMapEntity; these are real SDK constructor instances, not object-shaped substitutes.
      map.addChild(marker);
      return marker;
    });
    return () => {
      markerEntries.clear();
      activeMarkerRef.current = null;
      // destroy уже снял дочерние объекты при размонтировании карты.
      if (liveMapRef.current === map) {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- SDK entity subclasses are structurally compatible with YMapEntity; these are real SDK constructor instances, not object-shaped substitutes.
        markers.forEach((marker) => map.removeChild(marker));
      }
    };
  }, [state, offers]);

  useEffect(() => {
    if (state.status !== 'ready' || liveMapRef.current !== state.map) {
      return;
    }
    const previous = activeMarkerRef.current;
    const next = activeOfferId === null ? null : markersRef.current.get(activeOfferId) ?? null;
    if (previous === next) {
      return;
    }
    if (previous) {
      previous.element.classList.remove('map__pin--active');
      previous.marker.update({zIndex: 0});
    }
    if (next) {
      next.element.classList.add('map__pin--active');
      next.marker.update({zIndex: 1});
    }
    activeMarkerRef.current = next;
  }, [state, offers, activeOfferId]);

  return state.status;
}
