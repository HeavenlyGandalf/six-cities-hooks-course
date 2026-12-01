import {act, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, expect, it, vi} from 'vitest';
import {AuthText, TOAST_TIMEOUT_MS} from '../../const';
import {renderWithRouter} from '../../mocks/render-with-router';
import {createStore} from '../../store/store';
import {login, checkAuth} from '../../store/user/thunks';
import ToastRegion from './toast-region';

const credentials = {email: 'guest@example.com', password: 'abc1'};
afterEach(() => {
  vi.useRealTimers();
});
it('keeps action errors in one region and closes them by button', async () => {
  const store = createStore();
  store.dispatch(login.rejected(new Error('network'), 'error', credentials));
  store.dispatch(checkAuth.rejected(new Error('network'), 'check', undefined));
  renderWithRouter(<ToastRegion />, {store});
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getByRole('alert')).toHaveTextContent(AuthText.LoginError);
  await userEvent.click(screen.getByRole('button', {name: AuthText.Close}));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('expires notifications and clears timers when unmounted', () => {
  vi.useFakeTimers();
  const store = createStore();
  store.dispatch(login.rejected(new Error('network'), 'error', credentials));
  const {unmount} = renderWithRouter(<ToastRegion />, {store});
  act(() => {
    vi.advanceTimersByTime(TOAST_TIMEOUT_MS);
  });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  act(() => {
    store.dispatch(login.rejected(new Error('network'), 'again', credentials));
  });
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
