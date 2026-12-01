import {screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {renderWithRouter} from '../../mocks/render-with-router';
import type {AuthInfo} from '../../types/user';
import Header from './header';
import mainStyles from '../../styles/main.css?raw';

const user: AuthInfo = {
  name: 'Test',
  avatarUrl: '/img/avatars/user-1.svg',
  isPro: false,
  email: 'test.user@example.com',
  token: 'test-token',
};

describe('Header', () => {
  it('keeps the sign-out action free of native button borders and background', () => {
    const style = document.createElement('style');
    style.textContent = mainStyles;
    document.head.append(style);
    try {
      renderWithRouter(<Header user={user} favoriteCount={0} />);
      const computed = getComputedStyle(screen.getByRole('button', {name: 'Sign out'}));
      expect(computed.borderTopWidth).toBe('0px');
      expect(computed.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    } finally {
      style.remove();
    }
  });
  it('shows email, favorites count and Sign out for a signed-in user', () => {
    renderWithRouter(<Header user={user} favoriteCount={7} />);

    expect(screen.getByText('test.user@example.com')).toBeInTheDocument();
    expect(screen.getByLabelText('В избранном: 7')).toHaveTextContent('7');
    expect(screen.getByText('test.user@example.com').closest('a')).toHaveAttribute('href', '/favorites');
    expect(screen.getByRole('button', {name: 'Sign out'})).toBeEnabled();
    expect(screen.queryByRole('link', {name: 'Sign in'})).not.toBeInTheDocument();
  });

  it('keeps the full email in the link title, because the visible email can be cut with an ellipsis', () => {
    renderWithRouter(<Header user={user} favoriteCount={0} />);

    expect(screen.getByText('test.user@example.com').closest('a')).toHaveAttribute('title', 'test.user@example.com');
  });

  it('keeps the Sign out name when the visible label is hidden on a phone', () => {
    renderWithRouter(<Header user={user} favoriteCount={0} />);
    // На телефоне main.css скрывает подпись через display: none; jsdom стили вёрстки не грузит, поэтому скрываем вручную.
    const label = screen.getByText('Sign out');
    label.style.display = 'none';

    expect(screen.getByRole('button', {name: 'Sign out'})).toBeEnabled();
  });

  it('shows a Sign in link to /login for a guest', () => {
    renderWithRouter(<Header user={null} favoriteCount={0} />);

    expect(screen.getByRole('link', {name: 'Sign in'})).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', {name: 'Sign out'})).not.toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Sign in'})).not.toHaveAttribute('aria-current');
  });

  it('marks Sign in as the current page on the login page', () => {
    renderWithRouter(<Header user={null} favoriteCount={0} isSignInCurrent />);

    expect(screen.getByRole('link', {name: 'Sign in'})).toHaveAttribute('aria-current', 'page');
  });
});
