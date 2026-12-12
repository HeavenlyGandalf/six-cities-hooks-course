import {useNavigation} from 'react-router';
import Loader from '../loader/loader';
import {ViewTransition} from 'react';
import RetainedMain from './retained-main';
import {transitionClasses, transitionName} from '../../utils/view-transition';

function PageTransition() {
  const navigation = useNavigation();
  return (
    <>
      {navigation.state === 'loading' && <Loader />}
      <ViewTransition name={transitionName('page', 'root', 'router')} update={transitionClasses}>
        <RetainedMain />
      </ViewTransition>
    </>
  );
}

export default PageTransition;
