import {startTransition, useActionState, use, useEffect, useRef, useState} from 'react';
import {NavigationRouterContext} from '../../contexts/navigation-router-context';
import type {ReviewDraft} from '../../types/review';
import {useAppDispatch} from '../use-app-store/use-app-store';
import {sendReview, type ReviewToSend} from '../../services/review-api';
import {EMPTY_REVIEW_DRAFT, isReviewDraft, isReviewTextValid, isReviewValid} from '../../utils/review';
import {getReviewDraftKey} from '../../utils/storage-keys';
import {usePersistentState} from '../use-persistent-state/use-persistent-state';

interface SubmissionOwner {
  active: boolean;
  cancelled: Promise<void>;
  cancel: () => void;
}

function createSubmissionOwner(): SubmissionOwner {
  let cancel: () => void = () => undefined;
  const cancelled = new Promise<void>((resolve) => {
    cancel = resolve;
  });
  return {active: true, cancelled, cancel};
}

interface Submission {
  rating: number;
  draft: ReviewDraft;
  owner: SubmissionOwner;
  finish: () => void;
}

interface SubmissionResult {
  draft: ReviewDraft;
  owner: SubmissionOwner;
  isError: boolean;
}

export interface ReviewFormControls {
  rating: number | null;
  text: string;
  // Оценка и длина текста в пределах: Submit можно нажать.
  isValid: boolean;
  // Отзыв отправляется: форма заблокирована.
  isSubmitting: boolean;
  // Последняя отправка не удалась: оценка и текст остались в форме.
  isError: boolean;
  // Показать ошибку длины: поле уже покидали, текст не пустой и не проходит проверку.
  hasTextError: boolean;
  changeRating: (rating: number) => void;
  changeText: (text: string) => void;
  blurText: () => void;
  submit: () => void;
  formAction: () => Promise<void>;
}

// Форма отзыва к предложению offerId. Оценка и текст - черновик в localStorage (H6),
// результат и ожидание отправки - useActionState.
export type ReviewTransport = (review: ReviewToSend) => Promise<void>;

export function useReviewForm(offerId: string, transport?: ReviewTransport): ReviewFormControls {
  const appDispatch = useAppDispatch();
  const router = use(NavigationRouterContext);
  const [draft, setDraft, removeDraft] = usePersistentState(
    getReviewDraftKey(offerId),
    EMPTY_REVIEW_DRAFT,
    isReviewDraft,
  );
  const [isTextTouched, setIsTextTouched] = useState(false);
  // dispatch применится только к следующему рендеру, поэтому два Submit в одном такте
  // видят один и тот же status. ref меняется сразу и не даёт отправить отзыв дважды.
  const isSendingRef = useRef(false);
  const [initialOwner] = useState(createSubmissionOwner);
  const ownerRef = useRef(initialOwner);
  useEffect(() => {
    const owner = createSubmissionOwner();
    ownerRef.current = owner;
    const pathname = router?.state.location.pathname;
    // Ожидающий action и переход маршрута разделяют React transition. Завершаем
    // владение до commit навигации: иначе commit ожидал бы POST, а cleanup — commit.
    const unsubscribe = router?.subscribe(({location}) => {
      const currentOwner = ownerRef.current;
      if (location.pathname !== pathname) {
        currentOwner.active = false;
        currentOwner.cancel();
      } else if (!currentOwner.active) {
        // Быстрый уход и возврат могут произойти до размонтирования формы.
        ownerRef.current = createSubmissionOwner();
      }
    });
    return () => {
      unsubscribe?.();
      ownerRef.current.active = false;
      ownerRef.current.cancel();
    };
  }, [offerId, router]);

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const {rating, text} = draft;
  const isValid = isReviewValid(rating, text);

  const changeRating = (nextRating: number) => {
    if (isSendingRef.current) {
      return;
    }
    setDraft({...draft, rating: nextRating});
  };

  const changeText = (nextText: string) => {
    if (isSendingRef.current) {
      return;
    }
    setDraft({...draft, text: nextText});
  };

  const [result, dispatchAction, isPending] = useActionState<SubmissionResult | null, Submission>(
    async (_previousResult, submission) => {
      const {draft: submittedDraft, rating: submittedRating, owner, finish} = submission;
      try {
        // Уход завершает React action, но не отменяет POST и его правила Redux.
        // Поздний ответ уже не владеет черновиком.
        const review = {rating: submittedRating, text: submittedDraft.text.trim()};
        await Promise.race([transport ? transport(review) : sendReview(offerId, review, appDispatch), owner.cancelled]);
        let storedDraft: string | null;
        try {
          storedDraft = localStorage.getItem(getReviewDraftKey(offerId));
        } catch {
          storedDraft = JSON.stringify(submittedDraft);
        }
        if (owner.active && draftRef.current === submittedDraft && storedDraft === JSON.stringify(submittedDraft)) {
          removeDraft();
          setIsTextTouched(false);
        }
        return {draft: submittedDraft, owner, isError: false};
      } catch {
        return {draft: submittedDraft, owner, isError: true};
      } finally {
        isSendingRef.current = false;
        finish();
      }
    },
    null,
  );

  const blurText = () => {
    if (!isSendingRef.current) {
      setIsTextTouched(true);
    }
  };

  const formAction = (): Promise<void> => {
    if (isSendingRef.current || !ownerRef.current.active || rating === null || !isValid) {
      return Promise.resolve();
    }
    // Резервируем отправку до dispatch: React ставит actions в очередь, поэтому
    // проверка только внутри action пропустила бы повтор после первого ответа.
    isSendingRef.current = true;
    return new Promise<void>((finish) => {
      dispatchAction({draft, rating, owner: ownerRef.current, finish});
    });
  };

  const submit = () => {
    startTransition(() => {
      void formAction();
    });
  };

  return {
    rating,
    text,
    isValid,
    isSubmitting: isPending,
    isError: !isPending && result?.isError === true && result.owner.active && result.draft === draft,
    hasTextError: isTextTouched && text !== '' && !isReviewTextValid(text),
    changeRating,
    changeText,
    blurText,
    submit,
    formAction,
  };
}
