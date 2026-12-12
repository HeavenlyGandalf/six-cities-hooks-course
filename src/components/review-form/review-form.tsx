import {use, useId, type ChangeEvent, type JSX} from 'react';
import {useFetcher} from 'react-router';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import type {MutationResult} from '../../routes/offer-route';
import type {ReviewToSend} from '../../services/review-api';
import {RATING_TITLES, ReviewLength, UiText} from '../../const';
import {useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {selectReviewPending} from '../../store/reviews/selectors';
import ReviewSubmitButton from './review-submit-button';
import {useReviewForm} from '../../hooks/use-review-form/use-review-form';

// Строк в поле отзыва, как в вёрстке (course/markup/offer.html).
const TEXTAREA_ROWS = 5;

const HINT_ID = 'review-hint';
const ERROR_ID = 'review-error';
const SUBMIT_ERROR_ID = 'review-submit-error';

interface ReviewFormProps {
  offerId: string;
}

// Оценка и текст управляются черновиком H6; React action отправляет отзыв.
// Нативный reset после action отменён: только успешный POST очищает черновик.
// Во время отправки fieldset блокирует всё внутри, повторный Submit ничего не отправляет.
function ReviewForm({offerId}: ReviewFormProps): JSX.Element {
  const isPostPending = useAppSelector((state) => selectReviewPending(state, offerId));
  const fetcherId = useId();
  const fetcher = useFetcher<MutationResult>({key: fetcherId});
  const router = use(NavigationRouterContext);
  const transport = async (review: ReviewToSend) => {
    let result: unknown;
    // RR removes idle fetchers from its public state after notifying subscribers.
    // Capture this submission's result during notification, before submit resolves.
    const unsubscribe = router?.subscribe((state) => {
      const current = state.fetchers.get(fetcherId);
      if (current?.state === 'idle') {
        result = current.data;
      }
    });
    try {
      await fetcher.submit({intent: 'review', offerId, rating: String(review.rating), text: review.text}, {method: 'post', action: '/mutations'});
      if (!result || typeof result !== 'object' || !('ok' in result) || result.ok !== true) {
        throw new Error('Review could not be sent');
      }
    } finally {
      unsubscribe?.();
    }
  };
  const {
    rating, text, isValid, isSubmitting, isError, hasTextError,
    changeRating, changeText, blurText, formAction,
  } = useReviewForm(offerId, router ? transport : undefined);

  const handleRatingChange = (event: ChangeEvent<HTMLInputElement>) => {
    changeRating(Number(event.target.value));
  };

  const handleTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    changeText(event.target.value);
  };

  return (
    <form
      className="review-form"
      action={formAction}
      aria-busy={isSubmitting || undefined}
      onReset={(event) => {
        event.preventDefault();
      }}
    >
      <h3 className="review-form__title">{UiText.YourReview}</h3>
      {/* disabled на fieldset блокирует звёзды, текст и кнопку разом (course/markup/states.html). */}
      <fieldset className="review-form__body" disabled={isSubmitting}>
        <fieldset className="rating-input">
          <legend className="rating-input__legend">{UiText.YourRating}</legend>
          <div className="rating-input__stars">
            {RATING_TITLES.map((title, index) => {
              const value = index + 1;
              return (
                <label key={title} className="rating-input__star">
                  <input
                    className="rating-input__control"
                    type="radio"
                    name="rating"
                    value={value}
                    checked={rating === value}
                    onChange={handleRatingChange}
                  />
                  <svg aria-hidden="true"><use href="#icon-star" /></svg>
                  <span className="visually-hidden">{title}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="visually-hidden" htmlFor="review-text">{UiText.ReviewTextLabel}</label>
        <textarea
          className={`field review-form__textarea${hasTextError ? ' field--error' : ''}`}
          id="review-text"
          name="review"
          rows={TEXTAREA_ROWS}
          minLength={ReviewLength.Min}
          maxLength={ReviewLength.Max}
          aria-describedby={hasTextError ? `${HINT_ID} ${ERROR_ID}` : HINT_ID}
          aria-invalid={hasTextError || undefined}
          placeholder={UiText.ReviewPlaceholder}
          value={text}
          onChange={handleTextChange}
          onBlur={blurText}
        />
        {/* role="alert": ошибка появляется, когда фокус уже ушёл из поля, иначе скринридер её не прочтёт. */}
        {hasTextError && <p className="form-error" id={ERROR_ID} role="alert">{UiText.ReviewLengthError}</p>}
        <div className="review-form__footer">
          <p className="review-form__hint" id={HINT_ID}>
            {UiText.ReviewHint} <b>{UiText.ReviewHintMin}</b>.
          </p>
          <ReviewSubmitButton isValid={isValid} externalPending={isPostPending} errorId={isError ? SUBMIT_ERROR_ID : undefined} />
        </div>
        {isError && <p className="form-error" id={SUBMIT_ERROR_ID} role="alert">{UiText.ReviewSubmitError}</p>}
      </fieldset>
    </form>
  );
}

export default ReviewForm;
