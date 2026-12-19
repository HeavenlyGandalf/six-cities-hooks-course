import {Link} from 'react-router';
import {AppRoute, CITIES, UiText, type CityName} from '../../const';

interface CitiesNavProps {
  city: CityName;
  search: string;
  onCityChange: (city: CityName) => void;
}

export default function CitiesNav({city, search, onCityChange}: CitiesNavProps) {
  return (
    <nav className="cities" aria-label={UiText.CitiesLabel}>
      <div className="container">
        <ul className="cities__list">
          {CITIES.map((nextCity) => {
            const isActive = nextCity === city;
            return (
              <li key={nextCity}>
                <Link
                  className={`cities__link${isActive ? ' cities__link--active' : ''}`}
                  to={{pathname: AppRoute.Main, search}}
                  onClick={(event) => {
                    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) {
                      return;
                    }
                    event.preventDefault();
                    onCityChange(nextCity);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {nextCity}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
