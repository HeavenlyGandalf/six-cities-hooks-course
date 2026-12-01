import {TOKEN_KEY} from '../const';

export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY);
export const saveToken = (token: string): void => {
  localStorage.setItem(TOKEN_KEY, token);
};
export const dropToken = (): void => {
  localStorage.removeItem(TOKEN_KEY);
};
