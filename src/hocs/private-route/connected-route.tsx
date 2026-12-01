import type {ReactNode} from 'react';
import {useAppSelector} from '../../hooks/use-app-store/use-app-store';
import {selectAuthStatus} from '../../store/user/selectors';
import PrivateRoute, {type PrivateRouteMode} from './private-route';
export default function ConnectedRoute({mode, children}: {mode: PrivateRouteMode; children: ReactNode}) {
  const authStatus = useAppSelector(selectAuthStatus);
  return <PrivateRoute authStatus={authStatus} mode={mode}>{children}</PrivateRoute>;
}
