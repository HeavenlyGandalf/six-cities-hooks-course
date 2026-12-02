import {createAction} from '@reduxjs/toolkit';

export interface FavoriteIntent {offerId: string; owner: string; status: boolean; confirmed: boolean}
export const favoriteIntent = createAction<FavoriteIntent>('favorites/intent');
export const favoriteSettled = createAction<{offerId: string; owner: string; failed: boolean}>('favorites/settled');
