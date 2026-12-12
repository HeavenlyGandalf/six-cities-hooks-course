import {useEffect} from 'react';
import {isRouteErrorResponse, useRevalidator, useRouteError} from 'react-router';
import ErrorScreen from '../components/error-screen/error-screen';
import Loader from '../components/loader/loader';
import NotFoundPage from '../pages/not-found/not-found-page';
import {subscribeOnlineStatus, getOnlineSnapshot} from '../hooks/use-online-status/use-online-status';

export default function OfferRouteError() {
  const error: unknown = useRouteError();
  const {state, revalidate} = useRevalidator();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  useEffect(() => {
    let online = getOnlineSnapshot();
    return subscribeOnlineStatus(() => {
      const nextOnline = getOnlineSnapshot();
      if (!online && nextOnline && !notFound) {
        void revalidate();
      }
      online = nextOnline;
    });
  }, [notFound, revalidate]);
  if (state === 'loading') {
    return <Loader />;
  }
  const retry = () => {
    void revalidate();
  };
  return notFound ? <NotFoundPage /> : <ErrorScreen onRetry={retry} />;
}
