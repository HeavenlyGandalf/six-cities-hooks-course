import {useEffect} from 'react';
import {AuthText, TOAST_TIMEOUT_MS} from '../../const';
import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {removeNotification} from '../../store/notifications/notifications';
import {selectNotifications} from '../../store/notifications/selectors';
import type {Notification} from '../../types/notification';

function Toast({notification}: {notification: Notification}) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    const timeout = setTimeout(() => {
      dispatch(removeNotification(notification.id));
    }, TOAST_TIMEOUT_MS);
    return () => {
      clearTimeout(timeout);
    };
  }, [dispatch, notification.id]);
  const close = () => {
    dispatch(removeNotification(notification.id));
  };
  return (
    <div className="toast toast--error" role="alert">
      <p className="toast__text">{notification.message}</p>
      <button className="toast__close" type="button" aria-label={AuthText.Close} onClick={close}>×</button>
    </div>
  );
}
export default function ToastRegion() {
  const notifications = useAppSelector(selectNotifications);
  return <div className="toast-region" aria-label="Notifications">{notifications.map((notification) => <Toast key={notification.id} notification={notification} />)}</div>;
}
