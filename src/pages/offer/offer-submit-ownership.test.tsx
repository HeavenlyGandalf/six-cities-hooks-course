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

  it('keeps returned A editable but disables Submit until the old POST settles', async () => {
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
    expect(screen.getByRole('button', {name: 'Submit'})).toBeDisabled();
    expect(mock.history.post).toHaveLength(1);
    await act(async () => {
      finish?.([201, newReview]);
      await Promise.resolve();
    });
    expect(text).toHaveValue(updated);
    expect(screen.getByLabelText('perfect')).toBeChecked();
    expect(JSON.parse(localStorage.getItem(getReviewDraftKey(offer.id)) ?? 'null')).toEqual({rating: 5, text: updated});
  });
