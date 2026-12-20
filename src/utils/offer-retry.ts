import {RETRIES} from '../course-parameters';
import type {ApiError} from '../types/api-error';

// Both entry points use the same budget and eligibility for automatic recovery.
export const OFFER_RETRY_BUDGET = RETRIES;

export function canRetryOffer(failures: readonly (ApiError | undefined)[]): boolean {
  return failures.length > 0 && failures.every((error) => error?.kind === 'network' || error?.kind === 'server');
}
