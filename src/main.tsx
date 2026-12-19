import {getToken} from './services/token';
import {migrateStorage} from './services/migrate-storage';
import {createStore} from './store/store';
import {checkAuth} from './store/user/thunks';
import {fetchOffers} from './store/offers/api-actions';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {createBrowserRouter} from 'react-router';
import App from './components/app/app';
import {createAppRoutes} from './components/app/router';
import {ROOT_ELEMENT_ID} from './const';
import './styles/main.css';
import './styles/pages/main.css';
import './styles/pages/main-empty.css';
import './styles/pages/offer.css';
import './styles/pages/states.css';
import './styles/pages/favorites.css';
import './styles/pages/login.css';
import './styles/pages/not-found.css';
import './styles/adaptive.css';
import './styles/view-transitions.css';

const rootElement = document.getElementById(ROOT_ELEMENT_ID);

if (!rootElement) {
  throw new Error(`Element #${ROOT_ELEMENT_ID} not found`);
}

migrateStorage();
const store = createStore();
if (getToken()) {
  void store.dispatch(checkAuth()).then((result) => {
    if (checkAuth.rejected.match(result)) {
      void store.dispatch(fetchOffers());
    }
  });
} else {
  void store.dispatch(fetchOffers());
  void store.dispatch(checkAuth());
}

const router = createBrowserRouter(createAppRoutes(store));

createRoot(rootElement).render(
  <StrictMode>
    <App router={router} store={store} />
  </StrictMode>,
);
