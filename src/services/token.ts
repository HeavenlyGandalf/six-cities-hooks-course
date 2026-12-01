import {TOKEN_KEY} from '../const';

export const getToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    // Denied storage must not block public API requests.
    return null;
  }
};
export const saveToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token);
};
export const dropToken = (): void => {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Redux session cleanup still has to finish when storage is inaccessible.
  }
};
