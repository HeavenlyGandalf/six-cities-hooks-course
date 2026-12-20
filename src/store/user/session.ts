import {createAction, isRejectedWithValue} from '@reduxjs/toolkit';

export const sessionEnded = createAction<{reauthenticate: boolean} | undefined>('user/sessionEnded');
export function isUnauthorized(action: unknown): boolean {
  return isRejectedWithValue(action) && !action.meta.aborted && typeof action.payload === 'object' && action.payload !== null && 'kind' in action.payload && action.payload.kind === 'unauthorized';
}
