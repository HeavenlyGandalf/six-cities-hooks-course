import {ViewTransition} from 'react';
import {Outlet} from 'react-router';
import {transitionClasses, transitionName} from '../../utils/view-transition';

function PageTransition() {
  return (
    <ViewTransition name={transitionName('page', 'root', 'router')} update={transitionClasses}>
      <Outlet />
    </ViewTransition>
  );
}

export default PageTransition;
