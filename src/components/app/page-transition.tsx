import {useNavigation} from 'react-router';
import Loader from '../loader/loader';
import {ViewTransition} from 'react';
import RetainedMain from './retained-main';
import {transitionClasses, transitionName} from '../../utils/view-transition';

function PageTransition() {
  const navigation = useNavigation();
  const pending = navigation.state === 'loading';
  return (
    <>
      {pending && <div className="navigation-pending"><Loader /></div>}
      <ViewTransition name={transitionName('page', 'root', 'router')} update={transitionClasses}>
        <div className="navigation-content" inert={pending} aria-hidden={pending || undefined}>
          <RetainedMain />
        </div>
      </ViewTransition>
    </>
  );
}

export default PageTransition;
