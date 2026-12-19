import {STORAGE_PREFIX} from '../course-parameters';

export function getReviewDraftKey(offerId: string): string {
  return `${STORAGE_PREFIX}-draft-${offerId}`;
}
