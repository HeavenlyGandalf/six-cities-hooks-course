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
      const savedPosition = navigationType === NavigationType.Pop ? position : undefined;
      restore(savedPosition ?? 0, savedPosition === undefined ? location.hash : '');
    }
  }, [location, navigationType, position, restore]);
  return null;
}

export default ScrollManager;
