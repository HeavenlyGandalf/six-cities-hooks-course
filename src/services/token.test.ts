import {afterEach, expect, it} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from './api';
import {dropToken, getToken, saveToken} from './token';

afterEach(dropToken);
it('stores and removes the session token', () => {
  saveToken('session');
  expect(getToken()).toBe('session');
  dropToken();
  expect(getToken()).toBeNull();
});
it('keeps request dispatch synchronous so an immediate abort reaches its adapter', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  let observedSignal: AbortSignal | undefined;
  mock.onGet('/probe').reply((config) => {
    observedSignal = config.signal as AbortSignal;
    return [200, {}];
  });
  const controller = new AbortController();
  const request = api.get('/probe', {signal: controller.signal});
  controller.abort();
  await request.catch(() => undefined);
  expect(observedSignal?.aborted).toBe(true);
  mock.restore();
});
