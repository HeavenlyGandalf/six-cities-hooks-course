import {useLayoutEffect} from 'react';
import {NavigationType, useLocation, useNavigationType} from 'react-router';
import {AppRoute} from '../../const';
import {useScrollRestoration} from '../../hooks/use-scroll-restoration/use-scroll-restoration';

// Главная восстанавливает окно после commit порций; остальные страницы — здесь.
function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const {position, restore} = useScrollRestoration(location.key);
  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);
  useLayoutEffect(() => {
    if (location.pathname !== AppRoute.Main) {
      restore(navigationType === NavigationType.Pop ? position ?? 0 : 0);
    }
  }, [location, navigationType, position, restore]);
  return null;
}

export default ScrollManager;
