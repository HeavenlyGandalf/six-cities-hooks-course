export interface ApiError {
  kind: 'network' | 'server' | 'not-found' | 'unauthorized' | 'validation' | 'unknown';
  message: string;
  status?: number;
}
