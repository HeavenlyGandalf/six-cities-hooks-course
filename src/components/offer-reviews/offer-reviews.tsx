import type {JSX} from 'react';
import {Link} from 'react-router';
import {AppRoute, MAX_REVIEWS, UiText} from '../../const';
import type {Review} from '../../types/review';
import type {UserProfile} from '../../types/user';
import {getLatestReviews} from '../../utils/review';
import ReviewForm from '../review-form/review-form';
import ReviewsList from '../reviews-list/reviews-list';

interface OfferReviewsProps {
  offerId: string;
  reviews: Review[];
  // null - гость: вместо формы приглашение войти (course/markup/offer-not-logged.html).
  user: UserProfile | null;
}

function OfferReviews({offerId, reviews, user}: OfferReviewsProps): JSX.Element {
  return (
    <section className="offer__section reviews" aria-labelledby="reviews-title">
      {/* В заголовке общее число отзывов, в списке - не больше MAX_REVIEWS новых. */}
      <h2 className="offer__section-title" id="reviews-title">
        {UiText.ReviewsTitle} <span className="reviews__amount">{reviews.length}</span>
      </h2>
      <ReviewsList reviews={getLatestReviews(reviews, MAX_REVIEWS)} />
      {user ? (
        <ReviewForm offerId={offerId} />
      ) : (
        <p className="reviews__login">
          <Link to={AppRoute.Login}>{UiText.SignIn}</Link> {UiText.ReviewLoginSuffix}
        </p>
      )}
    </section>
  );
}

export default OfferReviews;
