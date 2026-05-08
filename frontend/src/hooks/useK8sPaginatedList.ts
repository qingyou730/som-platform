import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';

export function useK8sPaginatedList<T>(options: {
  queryKey: unknown[];
  queryFn: (options: { continueToken?: string; pageSize: number }) => Promise<{ items: T[]; continue?: string; remainingItemCount?: number }>;
  enabled?: boolean;
  pageSize?: number;
}) {
  const { queryKey, queryFn, enabled = true, pageSize = 20 } = options;

  // Internal state for continue token
  const [continueToken, setContinueToken] = useState<string | undefined>();

  // Track if we're in initial load vs load-more mode
  const isInitialLoadRef = useRef(true);

  // Track accumulated items separately from query data
  const [items, setItems] = useState<T[]>([]);

  // Reset trigger - incremented when pageSize changes
  const [resetKey, setResetKey] = useState(0);

  // Query: include continueToken and pageSize in queryKey so each page is a distinct query
  const query = useQuery({
    queryKey: [...queryKey, continueToken, pageSize, resetKey],
    queryFn: () => queryFn({ continueToken, pageSize }),
    enabled,
    staleTime: 0,
  });

  // When query data changes, accumulate items
  useEffect(() => {
    if (!query.data?.items) return;

    if (isInitialLoadRef.current) {
      setItems(query.data.items);
      isInitialLoadRef.current = false;
    } else {
      setItems((prev) => [...prev, ...query.data.items]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.dataUpdatedAt]);

  // Reset when base queryKey (without continueToken/pageSize) changes or resetKey changes
  useEffect(() => {
    setItems([]);
    isInitialLoadRef.current = true;
    setContinueToken(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(queryKey), resetKey]);

  // loadMore: set continueToken to trigger next page fetch
  const loadMore = useCallback(() => {
    const nextContinue = query.data?.continue;
    if (nextContinue) {
      setContinueToken(nextContinue);
    }
  }, [query.data?.continue]);

  // reset: called when pageSize changes to restart pagination
  const reset = useCallback(() => {
    setItems([]);
    isInitialLoadRef.current = true;
    setContinueToken(undefined);
    setResetKey((k) => k + 1);
  }, []);

  return {
    items,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    loadMore,
    reset,
    hasMore: !!query.data?.continue,
    remaining: query.data?.remainingItemCount || 0,
    total: items.length + (query.data?.remainingItemCount || 0),
  };
}
