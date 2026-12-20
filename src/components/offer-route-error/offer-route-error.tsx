import {useEffect} from 'react';
import {isRouteErrorResponse, useRevalidator, useRouteError} from 'react-router';
import ErrorScreen from '../error-screen/error-screen';
import Loader from '../loader/loader';
import NotFoundPage from '../../pages/not-found/not-found-page';
import {subscribeOnlineStatus, getOnlineSnapshot} from '../../hooks/use-online-status/use-online-status';

export default function OfferRouteError() {
  const error: unknown = useRouteError();
  const {state, revalidate} = useRevalidator();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const data: unknown = isRouteErrorResponse(error) ? error.data : null;
  const recoverable = typeof data === 'object' && data !== null
    && 'recoverable' in data && data.recoverable === true;
  useEffect(() => {
    let online = getOnlineSnapshot();
    return subscribeOnlineStatus(() => {
      const nextOnline = getOnlineSnapshot();
      if (!online && nextOnline && recoverable) {
        void revalidate();
      }
      online = nextOnline;
    });
  }, [recoverable, revalidate]);
  if (state === 'loading') {
    return <Loader />;
  }
  const retry = () => {
    void revalidate();
  };
  return notFound ? <NotFoundPage /> : <ErrorScreen onRetry={retry} />;
}
