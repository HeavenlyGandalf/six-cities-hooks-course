import {UiText} from '../../const';
import {useOnlineStatus} from '../../hooks/use-online-status/use-online-status';

export default function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) {
    return null;
  }
  return (
    <div className="offline-bar" role="status">
      <svg className="offline-bar__icon" aria-hidden="true"><use href="#icon-alert" /></svg>
      <span>{UiText.Offline}</span>
    </div>
  );
}
