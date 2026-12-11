import { useStore } from '../../state/store';
import { ReviewBody } from './ReviewBody';
import { ReviewHeader } from './ReviewHeader';
import './review.css';

export function ReviewView() {
  const { state } = useStore();
  const review = state.review;
  if (state.reviewLoading || !review) {
    return (
      <div className="review-loading" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-banner" />
        <div className="skeleton skeleton-body" />
      </div>
    );
  }
  return (
    <div className="review">
      <ReviewHeader review={review} />
      {/* A new recording starts fresh: first tab, its own first step, folded strip. */}
      <ReviewBody key={review.summary.id} review={review} />
    </div>
  );
}
