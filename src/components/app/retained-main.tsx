import {Activity, useState} from 'react';
import {Outlet, UNSAFE_LocationContext as LocationContext, useLocation, useNavigationType} from 'react-router';
import {AppRoute} from '../../const';
import {MainVisibilityContext} from '../../contexts/main-visibility-context';
import MainPage from '../../pages/main/main-page';

function RetainedMain() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const visible = location.pathname === AppRoute.Main;
  const [lastMain, setLastMain] = useState(visible ? {location, navigationType} : null);
  if (visible && (lastMain?.location !== location || lastMain.navigationType !== navigationType)) {
    setLastMain({location, navigationType});
  }
  const mainLocation = lastMain;

  return (
    <>
      {mainLocation && (
        <Activity mode={visible ? 'visible' : 'hidden'}>
          {/* Public context export preserves the last main URL and its navigation type. */}
          <LocationContext value={mainLocation}>
            <MainVisibilityContext value={visible}>
              <MainPage />
            </MainVisibilityContext>
          </LocationContext>
        </Activity>
      )}
      <Outlet />
    </>
  );
}

export default RetainedMain;
