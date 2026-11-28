import {createContext, use, ViewTransition} from 'react';
import {Outlet} from 'react-router';
import {transitionClasses, transitionName} from '../../utils/view-transition';

export const PageTransitionContext = createContext(false);

function PageTransition() {
  const isPathNavigation = use(PageTransitionContext);
  return (
    <ViewTransition name={transitionName('page', 'root', 'router')} update={isPathNavigation ? transitionClasses : 'none'}>
      <Outlet />
    </ViewTransition>
  );
}

export default PageTransition;
