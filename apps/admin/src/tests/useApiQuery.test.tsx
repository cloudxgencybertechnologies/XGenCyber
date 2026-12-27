import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useApiQuery, formatQueryError } from '../hooks/useApiQuery.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';

function TestQueryComponent({
  queryFn,
  param,
  enabled,
}: {
  queryFn: (signal: AbortSignal, p?: string) => Promise<{ message: string }>;
  param?: string;
  enabled?: boolean;
}) {
  const { data, loading, error, errorMessage, retry } = useApiQuery(
    (signal) => queryFn(signal, param),
    [param],
    { enabled },
  );

  return (
    <div>
      {loading && <p data-testid="loading">Loading...</p>}
      {error && <p data-testid="error">{errorMessage}</p>}
      {data && <p data-testid="data">{data.message}</p>}
      <button type="button" onClick={retry} data-testid="retry-btn">
        Retry
      </button>
    </div>
  );
}

describe('useApiQuery hook (D8, D9)', () => {
  it('loads data successfully on mount', async () => {
    const queryFn = vi.fn().mockResolvedValue({ message: 'Hello World' });

    render(<TestQueryComponent queryFn={queryFn} />);

    expect(screen.getByTestId('loading')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId('data').textContent).toBe('Hello World');
    });

    expect(screen.queryByTestId('loading')).toBeNull();
    expect(screen.queryByTestId('error')).toBeNull();
  });

  it('handles error state and allows manual retry', async () => {
    let callCount = 0;
    const queryFn = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        throw new Error('Database connection failed');
      }
      return { message: 'Recovered data' };
    });

    render(<TestQueryComponent queryFn={queryFn} />);

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Database connection failed');
    });
    expect(screen.queryByTestId('loading')).toBeNull();

    // Click retry
    fireEvent.click(screen.getByTestId('retry-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('data').textContent).toBe('Recovered data');
    });
    expect(screen.queryByTestId('error')).toBeNull();
  });

  it('aborts in-flight request when component unmounts', () => {
    let capturedSignal: AbortSignal | null = null;
    const queryFn = vi.fn().mockImplementation((signal: AbortSignal) => {
      capturedSignal = signal;
      return new Promise(() => {}); // never resolves
    });

    const { unmount } = render(<TestQueryComponent queryFn={queryFn} />);

    expect(capturedSignal).not.toBeNull();
    expect((capturedSignal as unknown as AbortSignal).aborted).toBe(false);

    unmount();

    expect((capturedSignal as unknown as AbortSignal).aborted).toBe(true);
  });

  it('aborts in-flight request when dependency changes', async () => {
    const signals: AbortSignal[] = [];
    const queryFn = vi.fn().mockImplementation((signal: AbortSignal) => {
      signals.push(signal);
      return new Promise(() => {}); // never resolves
    });

    function Wrapper() {
      const [filter, setFilter] = useState('first');
      return (
        <div>
          <button type="button" onClick={() => setFilter('second')} data-testid="change-btn">
            Change
          </button>
          <TestQueryComponent queryFn={queryFn} param={filter} />
        </div>
      );
    }

    render(<Wrapper />);

    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(false);

    // Trigger dependency change
    fireEvent.click(screen.getByTestId('change-btn'));

    expect(signals).toHaveLength(2);
    // The previous signal must be aborted
    expect(signals[0]?.aborted).toBe(true);
    // The new signal is active
    expect(signals[1]?.aborted).toBe(false);
  });

  it('stale earlier response never overwrites newer response', async () => {
    let resolveFirst: ((val: { message: string }) => void) | null = null;
    let resolveSecond: ((val: { message: string }) => void) | null = null;

    const queryFn = vi.fn().mockImplementation((_signal: AbortSignal, param?: string) => {
      if (param === 'first') {
        return new Promise<{ message: string }>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return new Promise<{ message: string }>((resolve) => {
        resolveSecond = resolve;
      });
    });

    function Wrapper() {
      const [filter, setFilter] = useState('first');
      return (
        <div>
          <button type="button" onClick={() => setFilter('second')} data-testid="change-btn">
            Change
          </button>
          <TestQueryComponent queryFn={queryFn} param={filter} />
        </div>
      );
    }

    render(<Wrapper />);

    // Switch param to 'second'
    fireEvent.click(screen.getByTestId('change-btn'));

    // Second request finishes FIRST
    resolveSecond!({ message: 'Result from second request' });

    await waitFor(() => {
      expect(screen.getByTestId('data').textContent).toBe('Result from second request');
    });

    // First request finishes LATER (stale)
    resolveFirst!({ message: 'Stale result from first request' });

    // Ensure the data was NOT overwritten by the stale result
    expect(screen.getByTestId('data').textContent).toBe('Result from second request');
  });

  it('formats 429 rate limit error with retryAfterSeconds', async () => {
    const rateLimitError = new ApiError({
      status: 429,
      code: ErrorCodes.RATE_LIMITED,
      message: 'Too many requests',
      retryAfterSeconds: 45,
    });

    const queryFn = vi.fn().mockRejectedValue(rateLimitError);

    render(<TestQueryComponent queryFn={queryFn} />);

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe(
        'Too many requests. Try again in 45 seconds',
      );
    });
  });

  it('formats 429 rate limit error without retryAfterSeconds', async () => {
    const rateLimitError = new ApiError({
      status: 429,
      code: ErrorCodes.RATE_LIMITED,
      message: 'Too many requests',
    });

    const queryFn = vi.fn().mockRejectedValue(rateLimitError);

    render(<TestQueryComponent queryFn={queryFn} />);

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Too many requests. Try again later');
    });
  });

  it('respects enabled: false and does not trigger query', () => {
    const queryFn = vi.fn().mockResolvedValue({ message: 'Disabled' });

    render(<TestQueryComponent queryFn={queryFn} enabled={false} />);

    expect(queryFn).not.toHaveBeenCalled();
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it('formatQueryError helper handles various error types', () => {
    expect(formatQueryError(new Error('Simple failure'))).toBe('Simple failure');
    expect(formatQueryError('String error')).toBe('String error');
    expect(formatQueryError(null)).toBe('An unexpected error occurred.');
  });
});
