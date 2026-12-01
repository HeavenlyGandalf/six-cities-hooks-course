import {afterEach, expect, it, vi} from 'vitest';
import MockAdapter from 'axios-mock-adapter';
import {createAPI} from './api';
import {dropToken, getToken, saveToken} from './token';

afterEach(() => {
  vi.restoreAllMocks();
  dropToken();
});
it('stores and removes the session token', () => {
  saveToken('session');
  expect(getToken()).toBe('session');
  dropToken();
  expect(getToken()).toBeNull();
});

it('omits X-Token after its removal on an already used client', async () => {
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onGet('/probe').reply(200, []);
  saveToken('session');
  await api.get('/probe');
  expect(mock.history.get[0].headers?.['X-Token']).toBe('session');
  dropToken();
  await api.get('/probe');
  expect(mock.history.get[1].headers?.['X-Token']).toBeUndefined();
  mock.restore();
});

it('allows public requests when browser storage access is denied', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('Denied', 'SecurityError');
  });
  const api = createAPI();
  const mock = new MockAdapter(api);
  mock.onGet('/probe').reply(200, []);
  await expect(api.get('/probe')).resolves.toMatchObject({status: 200});
  mock.restore();
});

it('allows session cleanup when browser storage access is denied', () => {
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new DOMException('Denied', 'SecurityError');
  });
  expect(dropToken).not.toThrow();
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
