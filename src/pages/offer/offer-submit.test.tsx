import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter} from 'react-router';
import {afterEach, describe, expect, it} from 'vitest';
import {createAPI} from '../../services/api';
import {createStore} from '../../store/store';
import {checkAuth} from '../../store/user/thunks';
import {sessionEnded} from '../../store/user/session';
import {fullOffers} from '../../mocks/offer';
import {reviews} from '../../mocks/reviews';
import {authInfo} from '../../mocks/user';
import {mockOfferApi} from '../../mocks/mock-offer-api';
import {getReviewDraftKey} from '../../utils/storage-keys';
import App from '../../components/app/app';
import {createAppRoutes} from '../../components/app/router';

const [offer, other] = fullOffers;
const comment = 'A comfortable and quiet apartment with everything we needed during our visit.';
const newReview = {...reviews[0], id: 'new-server-review', date: '2030-01-01', comment};
function setup(auth = true) {
  const api = createAPI();
  const mock = mockOfferApi(api);
  const store = createStore(api);
  store.dispatch(sessionEnded());
  if (auth) {
    const {token: _token, ...profile} = authInfo;
    store.dispatch(checkAuth.pending('auth', undefined));
    store.dispatch(checkAuth.fulfilled(profile, 'auth', undefined));
  }
  const router = createMemoryRouter(createAppRoutes(store), {initialEntries: [`/offer/${offer.id}`]});
  render(<App router={router} store={store} />);
  return {mock, store, router};
}
async function fillReview() {
  const user = userEvent.setup();
  const text = await screen.findByLabelText('Review text');
  await user.click(screen.getByLabelText('good'));
  await user.click(text);
  await user.paste(`  ${comment}  `);
  await user.click(screen.getByRole('button', {name: 'Submit'}));
  return text;
}
afterEach(() => {
  localStorage.clear();
});

describe('offer real review form and Redux API', () => {
  it('locks the form, sends a trimmed comment, updates the list/count and removes the draft', async () => {
    const {mock, store} = setup();
    let finish: ((response: [number, typeof newReview]) => void) | undefined;
    mock.onPost(`/comments/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const text = await fillReview();
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    expect(JSON.parse(mock.history.post[0].data as string)).toEqual({comment, rating: 4});
    expect(screen.getByRole('group', {name: 'Your rating'}).closest('fieldset')).toBeDisabled();
    expect(screen.getByRole('button', {name: 'Sending...'})).toBeDisabled();
    expect(localStorage.getItem(getReviewDraftKey(offer.id))).not.toBeNull();
    await act(async () => {
      finish?.([201, newReview]); await Promise.resolve();
    });
    await waitFor(() => expect(text).toHaveValue(''));
    const section = screen.getByRole('region', {name: `Reviews · ${String(reviews.length + 1)}`});
    expect(within(section).getAllByText(comment)).toHaveLength(1);
    expect(store.getState().reviews.data.at(-1)).toEqual(newReview);
    expect(localStorage.getItem(getReviewDraftKey(offer.id))).toBeNull();
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
  });

  it.each([400, 500, 'network'])('retains the form and draft, and shows a toast on %s', async (status) => {
    const {mock} = setup();
    if (status === 'network') {
      mock.onPost(`/comments/${offer.id}`).networkError();
    } else {
      mock.onPost(`/comments/${offer.id}`).reply(Number(status));
    }
    const text = await fillReview();
    await waitFor(() => expect(screen.getByRole('button', {name: 'Submit'})).toBeEnabled());
    expect(text).toHaveValue(`  ${comment}  `);
    expect(screen.getByLabelText('good')).toBeChecked();
    expect(JSON.parse(localStorage.getItem(getReviewDraftKey(offer.id)) ?? '')).toEqual({rating: 4, text: `  ${comment}  `});
    expect(document.querySelector('.toast-region')).toHaveTextContent('Could not send the review. Try again');
    expect(screen.getByRole('region', {name: `Reviews · ${String(reviews.length)}`})).toBeInTheDocument();
  });

  it('ends the session on current POST 401 and preserves the draft', async () => {
    const {mock, store} = setup();
    mock.onPost(`/comments/${offer.id}`).reply(401);
    await fillReview();
    await screen.findByText('to leave a review', {exact: false});
    expect(store.getState().user.authStatus).toBe('no-auth');
    expect(localStorage.getItem(getReviewDraftKey(offer.id))).not.toBeNull();
    expect(document.querySelector('.toast-region')).toHaveTextContent('Could not send the review. Try again');
  });

  it('never offers a submit action to a guest', async () => {
    const {mock} = setup(false);
    await screen.findByRole('heading', {name: offer.title});
    expect(screen.queryByLabelText('Review text')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Submit'})).not.toBeInTheDocument();
    expect(mock.history.post).toHaveLength(0);
  });

  it('does not add a late POST for A to B or clear the draft of B', async () => {
    const {mock, store, router} = setup();
    let finish: ((response: [number, typeof newReview]) => void) | undefined;
    mock.onPost(`/comments/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    await fillReview();
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    const otherDraft = {rating: 5, text: 'Draft for the other offer'};
    localStorage.setItem(getReviewDraftKey(other.id), JSON.stringify(otherDraft));
    await act(() => router.navigate(`/offer/${other.id}`));
    await screen.findByRole('heading', {name: other.title});
    expect(screen.getByLabelText('Review text')).toHaveValue(otherDraft.text);
    await act(async () => {
      finish?.([201, newReview]); await Promise.resolve();
    });
    expect(store.getState().reviews.offerId).toBe(other.id);
    expect(store.getState().reviews.data.some((item) => item.id === newReview.id)).toBe(false);
    expect(screen.getByLabelText('Review text')).toHaveValue(otherDraft.text);
    expect(localStorage.getItem(getReviewDraftKey(other.id))).toBe(JSON.stringify(otherDraft));
  });
  it('preserves new edits to A after A → B → A while its old POST finishes', async () => {
    const {mock, router} = setup();
    let finish: ((response: [number, typeof newReview]) => void) | undefined;
    mock.onPost(`/comments/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    await fillReview();
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    await act(() => router.navigate(`/offer/${other.id}`));
    await screen.findByRole('heading', {name: other.title});
    await act(() => router.navigate(`/offer/${offer.id}`));
    const text = await screen.findByLabelText('Review text');
    const user = userEvent.setup();
    await user.clear(text);
    await user.click(text);
    const updated = `${comment} This is a new draft after returning.`;
    await user.paste(updated);
    await user.click(screen.getByLabelText('perfect'));
    await act(async () => {
      finish?.([201, newReview]);
      await Promise.resolve();
    });
    expect(text).toHaveValue(updated);
    expect(screen.getByLabelText('perfect')).toBeChecked();
    expect(JSON.parse(localStorage.getItem(getReviewDraftKey(offer.id)) ?? 'null')).toEqual({rating: 5, text: updated});
  });

  it('keeps a late failure for A as a global toast without changing B or its draft', async () => {
    const {mock, store, router} = setup();
    let finish: ((response: [number]) => void) | undefined;
    mock.onPost(`/comments/${offer.id}`).reply(() => new Promise((resolve) => {
      finish = resolve;
    }));
    await fillReview();
    await waitFor(() => {
      expect(mock.history.post).toHaveLength(1);
    });
    const otherDraft = {rating: 5, text: 'Unsubmitted draft for B'};
    localStorage.setItem(getReviewDraftKey(other.id), JSON.stringify(otherDraft));
    await act(() => router.navigate(`/offer/${other.id}`));
    await screen.findByRole('heading', {name: other.title});
    await act(async () => {
      finish?.([500]);
      await Promise.resolve();
    });
    await waitFor(() => expect(document.querySelector('.toast-region')).toHaveTextContent('Could not send the review. Try again'));
    expect(store.getState().reviews).toMatchObject({offerId: other.id, data: reviews});
    expect(screen.getByLabelText('Review text')).toHaveValue(otherDraft.text);
    expect(screen.getByLabelText('perfect')).toBeChecked();
    expect(localStorage.getItem(getReviewDraftKey(other.id))).toBe(JSON.stringify(otherDraft));
    expect(document.querySelector('.review-form')).not.toHaveTextContent('Could not send the review. Try again');
  });

});
