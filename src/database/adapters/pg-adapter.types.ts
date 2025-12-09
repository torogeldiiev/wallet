export const PG_ADAPTER_QUERY_DURATION_RESULT = Symbol('PG_ADAPTER_QUERY_DURATION_RESULT');
export const PG_ADAPTER_QUERY_COUNT_RESULT = Symbol('PG_ADAPTER_QUERY_COUNT_RESULT');
export const PG_ADAPTER_QUERY_PENDING_COUNT_RESULT = Symbol(
  'PG_ADAPTER_QUERY_PENDING_COUNT_RESULT',
);
export const PG_ADAPTER_QUERY_PENDING_DURATION_RESULT = Symbol(
  'PG_ADAPTER_QUERY_PENDING_DURATION_RESULT',
);

export interface IPgAdapterQueryDurationResultEventArgs {
  type: 'query' | 'pending_and_query';
  duration: number;
  pg_pool: string;
}

export interface IPgAdapterQueryPendingDurationResultEventArgs {
  duration: number;
  pg_pool: string;
}

export interface IPgAdapterQueryCountResultEventArgs {
  status: 'total' | 'success' | 'fail';
  pg_pool: string;
}

export interface IPgAdapterQueryPendingCountResultEventArgs {
  action: 'increase' | 'decrease';
  pg_pool: string;
}
