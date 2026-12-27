import { useState, useEffect, useRef, useCallback } from 'react';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';

export interface UseApiQueryOptions {
  enabled?: boolean;
}

export interface UseApiQueryResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  errorMessage: string | null;
  retry: () => void;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
}

export function formatQueryError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429 || err.code === ErrorCodes.RATE_LIMITED) {
      return err.retryAfterSeconds != null
        ? `Too many requests. Try again in ${err.retryAfterSeconds} seconds`
        : 'Too many requests. Try again later';
    }
    return err.message || 'An error occurred while communicating with the server.';
  }
  if (err instanceof Error) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim().length > 0) {
    return err;
  }
  return 'An unexpected error occurred.';
}

/**
 * Custom data-fetching hook with automatic AbortSignal propagation,
 * unmount cleanup, deps change abort, and race condition prevention (stale requests ignored).
 */
export function useApiQuery<T>(
  queryFn: (signal: AbortSignal) => Promise<T>,
  deps: unknown[] = [],
  options: UseApiQueryOptions = {},
): UseApiQueryResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(options.enabled !== false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);

  const queryFnRef = useRef(queryFn);
  queryFnRef.current = queryFn;

  const reqSeqRef = useRef<number>(0);

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (options.enabled === false) {
      setLoading(false);
      return;
    }

    const currentSeq = ++reqSeqRef.current;
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    queryFnRef.current(controller.signal)
      .then((result) => {
        if (reqSeqRef.current === currentSeq) {
          setData(result);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        if (reqSeqRef.current === currentSeq) {
          const resolvedErr = err instanceof Error ? err : new Error(String(err));
          setError(resolvedErr);
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [...deps, retryCount, options.enabled]);

  return {
    data,
    loading,
    error,
    errorMessage: error ? formatQueryError(error) : null,
    retry,
    setData,
  };
}
