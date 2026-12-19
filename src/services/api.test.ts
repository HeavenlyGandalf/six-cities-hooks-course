import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {API_JITTER_MAX_MS, REQUEST_TIMEOUT_MS, APIRoute, BACKEND_URL} from '../const';
import {createAPI, normalizeApiError} from './api';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('API client', () => {
  it('uses the course fallback, timeout and environment URL', () => {
    vi.stubEnv('VITE_API_URL', undefined);
    expect(createAPI().defaults).toMatchObject({baseURL: BACKEND_URL, timeout: REQUEST_TIMEOUT_MS});
    vi.stubEnv('VITE_API_URL', '');
    expect(createAPI().defaults.baseURL).toBe(BACKEND_URL);
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000/six-cities');
    expect(createAPI().defaults.baseURL).toBe('http://localhost:3000/six-cities');
  });

  it('preserves normalized API errors', () => {
    const error = {kind: 'validation', message: 'Invalid review', status: 400};
    expect(normalizeApiError(error)).toEqual(error);
  });

  it('rejects malformed normalized errors', () => {
    expect(normalizeApiError({kind: 'invalid', message: 42})).toEqual({
      kind: 'unknown', message: 'Unknown error',
    });
  });

  it.each(['network', 'timeout', 'http'] as const)('normalizes %s failures', async (kind) => {
    const api = createAPI();
    const mock = new MockAdapter(api);
    const handler = mock.onGet(APIRoute.Offers);
    if (kind === 'network') {
      handler.networkError();
    } else if (kind === 'timeout') {
      handler.timeout();
    } else {
      handler.reply(503);
    }
    await expect(api.get(APIRoute.Offers)).rejects.toMatchObject({kind: kind === 'http' ? 'server' : 'network'});
    mock.restore();
  });

  it.each([[401, 'unauthorized'], [404, 'not-found'], [400, 'validation'], [409, 'validation']])(
    'classifies HTTP %s as %s', async (status, kind) => {
      const api = createAPI();
      const mock = new MockAdapter(api);
      mock.onGet(APIRoute.Offers).reply(status);
      await expect(api.get(APIRoute.Offers)).rejects.toMatchObject({kind, status});
      mock.restore();
    },
  );

  it('preserves cancellation', async () => {
    const api = createAPI();
    const controller = new AbortController();
    controller.abort();
    await expect(api.get(APIRoute.Offers, {signal: controller.signal})).rejects.toSatisfy(axios.isCancel);
  });

  it('serializes unknown failures', () => {
    expect(normalizeApiError(new Error('failed'))).toEqual({kind: 'unknown', message: 'failed'});
  });

  it.each([[true, 'false'], [false, 'true']])('does not delay for DEV=%s and JITTER=%s', async (dev, jitter) => {
    vi.stubEnv('DEV', dev);
    vi.stubEnv('VITE_API_JITTER', jitter);
    const api = createAPI();
    const mock = new MockAdapter(api);
    mock.onGet(APIRoute.Offers).reply(200, []);
    const timer = vi.spyOn(globalThis, 'setTimeout');
    await api.get(APIRoute.Offers);
    expect(timer).not.toHaveBeenCalled();
    mock.restore();
  });

  it('delays only opted-in development responses by at most 2000 ms', async () => {
    vi.useFakeTimers();
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_API_JITTER', 'true');
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const api = createAPI();
    const mock = new MockAdapter(api);
    mock.onGet(APIRoute.Offers).reply(200, []);
    let settled = false;
    const request = api.get(APIRoute.Offers).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(API_JITTER_MAX_MS / 2);
    await request;
    expect(settled).toBe(true);
    mock.restore();
  });
});
