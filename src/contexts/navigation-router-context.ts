import {createContext} from 'react';
import type {DataRouter} from 'react-router';

// Сигнал смены адреса доступен до commit перехода интерфейса.
export const NavigationRouterContext = createContext<DataRouter | null>(null);
