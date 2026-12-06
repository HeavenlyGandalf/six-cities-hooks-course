import {ViewTransition} from 'react';
import RetainedMain from './retained-main';
import {transitionClasses, transitionName} from '../../utils/view-transition';

function PageTransition() {
  return (
    <ViewTransition name={transitionName('page', 'root', 'router')} update={transitionClasses}>
      <RetainedMain />
    </ViewTransition>
  );
}

export default PageTransition;
