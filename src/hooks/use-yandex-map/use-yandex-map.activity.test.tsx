import {Activity, useRef} from 'react';
import {act, render, waitFor} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {offers} from '../../mocks/offers';
import {installYmaps3} from '../../mocks/ymaps3';
import type {City} from '../../types/offer';
import {toLngLat} from '../../utils/map';
import {useYandexMap} from './use-yandex-map';

vi.mock('../../services/yandex-maps', () => ({loadYandexMaps: async () => {
  await ymaps3.ready;
  return ymaps3;
}}));

afterEach(() => vi.unstubAllGlobals());

function MapProbe({city}: {city: City}) {
  const ref = useRef<HTMLDivElement>(null);
  useYandexMap(ref, city, offers, offers[0].id);
  return <div ref={ref} />;
}

it('replays Activity effects on a fresh map with the current city', async () => {
  const maps = installYmaps3();
  const city = offers[0].city;
  const nextCity = {name: 'Hamburg', location: {latitude: 53, longitude: 10, zoom: 12}};
  const {rerender} = render(<Activity mode="visible"><MapProbe city={city} /></Activity>);
  await waitFor(() => {
    expect(maps[0]?.markers).toHaveLength(offers.length);
  });
  const oldMap = maps[0];
  rerender(<Activity mode="hidden"><MapProbe city={nextCity} /></Activity>);
  expect(oldMap.destroy).toHaveBeenCalledOnce();
  oldMap.addChild.mockClear();
  oldMap.update.mockClear();
  rerender(<Activity mode="visible"><MapProbe city={nextCity} /></Activity>);
  await waitFor(() => {
    expect(maps).toHaveLength(2);
  });
  expect(oldMap.update).not.toHaveBeenCalled();
  expect(oldMap.addChild).not.toHaveBeenCalled();
  expect(maps[1].props.location).toEqual({center: toLngLat(nextCity.location), zoom: nextCity.location.zoom});
  expect(maps[1].markers).toHaveLength(offers.length);
});


it('does not create a map when the pending API resolves hidden and initializes current city on reveal', async () => {
  let resolveReady: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  const maps = installYmaps3(ready);
  const city = offers[0].city;
  const nextCity = {name: 'Hamburg', location: {latitude: 53, longitude: 10, zoom: 12}};
  const {rerender, unmount} = render(<Activity mode="visible"><MapProbe city={city} /></Activity>);
  expect(maps).toHaveLength(0);
  rerender(<Activity mode="hidden"><MapProbe city={nextCity} /></Activity>);
  await act(async () => {
    resolveReady();
    await ready;
  });
  expect(maps).toHaveLength(0);
  rerender(<Activity mode="visible"><MapProbe city={nextCity} /></Activity>);
  await waitFor(() => {
    expect(maps).toHaveLength(1);
  });
  expect(maps[0].props.location).toEqual({center: toLngLat(nextCity.location), zoom: nextCity.location.zoom});
  expect(maps[0].markers).toHaveLength(offers.length);
  expect(maps[0].destroy).not.toHaveBeenCalled();
  unmount();
  expect(maps[0].destroy).toHaveBeenCalledOnce();
});
