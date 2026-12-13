import {useRef, useState, type SubmitEvent, type JSX} from 'react';
import {useAppDispatch, useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {login} from '../../store/user/thunks';
import {selectUserRequestStatus} from '../../store/user/selectors';
import {changeCity} from '../../store/city/city';
import {Link} from 'react-router';
import Footer from '../../components/footer/footer';
import Header from '../../components/header/connected-header';
import {AppRoute, AuthText, CITIES, RequestStatus, LOGIN_CITY_IMAGE, PageTitle, UiText} from '../../const';
import {formatPageTitle} from '../../utils/format';

// Размеры фото города из вёрстки (course/markup/login.html).
const CityImageSize = {
  Width: 800,
  Height: 600,
} as const;

// Этап 2 статичный: форма в чистом состоянии без обработчиков, город фиксированный.
// Отправка и проверка пароля - история 7.2, случайный город - там же.
function LoginPage(): JSX.Element {
  const dispatch = useAppDispatch();
  const pending = useAppSelector(selectUserRequestStatus) === RequestStatus.Loading;
  const sendingRef = useRef(false);
  const [city] = useState(() => CITIES[Math.floor(Math.random() * CITIES.length)]);
  const [emailError, setEmailError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || sendingRef.current) {
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const emailValue = data.get('email');
    const email = typeof emailValue === 'string' ? emailValue.trim() : '';
    const passwordValue = data.get('password');
    const password = typeof passwordValue === 'string' ? passwordValue : '';
    const emailInput = form.elements.namedItem('email');
    const invalidEmail = !email || !(emailInput instanceof HTMLInputElement) || !emailInput.validity.valid;
    const invalidPassword = !/[a-zA-Z]/.test(password) || !/\d/.test(password);
    setEmailError(invalidEmail);
    setPasswordError(invalidPassword);
    if (invalidEmail || invalidPassword) {
      return;
    }
    sendingRef.current = true;
    void dispatch(login({email, password})).finally(() => {
      sendingRef.current = false;
    });
  };
  return (
    <div className="page">
      <title>{formatPageTitle(PageTitle.Login)}</title>
      <Header isSignInCurrent />

      <main className="page__main">
        <div className="container login">
          <section className="login__panel" aria-labelledby="login-title">
            <h1 className="login__title" id="login-title">{UiText.SignIn}</h1>

            <form className="login__form" onSubmit={submit} noValidate aria-busy={pending}>
              <div className="login__group">
                <label className="login__label" htmlFor="login-email">{UiText.EmailLabel}</label>
                <input
                  className={`field${emailError ? ' field--error' : ''}`}
                  aria-invalid={emailError}
                  aria-describedby={emailError ? 'login-email-error' : undefined}
                  id="login-email"
                  type="email"
                  name="email"
                  placeholder={UiText.EmailPlaceholder}
                  autoComplete="email"
                  required
                />
                {emailError && <p id="login-email-error" role="alert">{AuthText.EmailError}</p>}
              </div>

              <div className="login__group">
                <label className="login__label" htmlFor="login-password">{UiText.PasswordLabel}</label>
                <input
                  className={`field${passwordError ? ' field--error' : ''}`}
                  aria-invalid={passwordError}
                  id="login-password"
                  type="password"
                  name="password"
                  placeholder={UiText.PasswordPlaceholder}
                  autoComplete="current-password"
                  required
                  aria-describedby="login-password-hint"
                />
                <p className="login__hint" id="login-password-hint" role={passwordError ? 'alert' : undefined}>{UiText.PasswordHint}</p>
              </div>

              <button className="button login__submit" type="submit" disabled={pending} aria-busy={pending}>{UiText.SignIn}</button>
            </form>
          </section>

          <Link
            className="login__city" to={AppRoute.Main} onClick={(event) => {
              if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) {
                return;
              }
              dispatch(changeCity(city));
            }}
          >
            <img
              className="login__city-image"
              src={LOGIN_CITY_IMAGE}
              width={CityImageSize.Width}
              height={CityImageSize.Height}
              alt=""
            />
            <span className="login__city-text">
              <span className="login__city-caption">{UiText.Explore}</span>
              {/* Пробел между словами, как в вёрстке: иначе ссылка читается как «ExploreParis». */}
              {' '}
              <span className="login__city-name">{city}</span>
            </span>
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default LoginPage;
