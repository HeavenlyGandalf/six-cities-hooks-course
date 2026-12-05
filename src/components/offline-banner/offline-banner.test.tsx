import {act, render, screen} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {UiText} from '../../const';
import OfflineBanner from './offline-banner';

afterEach(() => vi.restoreAllMocks());

it('shows the course status markup only while offline', () => {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  const {container} = render(<OfflineBanner />);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  online.mockReturnValue(false);
  act(() => {
    window.dispatchEvent(new Event('offline'));
  });
  expect(screen.getByRole('status')).toHaveTextContent(UiText.Offline);
  expect(screen.getByRole('status')).toHaveClass('offline-bar');
  expect(container.querySelector('svg.offline-bar__icon')).toHaveAttribute('aria-hidden', 'true');
  online.mockReturnValue(true);
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
