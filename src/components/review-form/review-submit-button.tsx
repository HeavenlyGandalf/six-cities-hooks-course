import type {JSX} from 'react';
import {useFormStatus} from 'react-dom';
import {UiText} from '../../const';

interface ReviewSubmitButtonProps {
  isValid: boolean;
  errorId?: string;
}

function ReviewSubmitButton({isValid, errorId}: ReviewSubmitButtonProps): JSX.Element {
  const {pending} = useFormStatus();

  return (
    <button
      className="button review-form__submit"
      type="submit"
      disabled={!isValid || pending}
      aria-busy={pending || undefined}
      aria-describedby={errorId}
    >
      {pending && <span className="spinner spinner--small" aria-hidden="true" />}
      {pending ? UiText.Sending : UiText.Submit}
    </button>
  );
}

export default ReviewSubmitButton;
