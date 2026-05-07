import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';

export function useK8sPaginatedList<T>(options: {
  queryKey: unknown[];
  queryFn: (continueToken?: string) => Promise<{ items: T[]; continue?: string; remainingItemCount?: number }>;
  enabled?: boolean;
}) {
  const { queryKey, queryFn, enabled = true } = options;

  // Internal state for continue token (NOT in queryKey)
  const [continueToken, setContinueToken] = useState<string | undefined>();

  // Query: queryKey does NOT include continueToken
  // queryFn reads continueToken from closure - it will be recreated on each render with latest value
  const query = useQuery({
    queryKey,
    queryFn: () => queryFn(continueToken),
    enabled,
  });

  // Accumulated items state
  const [items, setItems] = useState<T[]>([]);

  // Track previous continueToken to detect loadMore
  const continueTokenRef = useRef<string | undefined>(undefined);

  // When query data changes (new page fetched), accumulate items
  useEffect(() => {
    if (!query.data?.items) return;

    // Initial load: set items directly (continueTokenRef.current === undefined)
    // Load more: append items (continueTokenRef.current !== undefined)
    if (continueTokenRef.current === undefined) {
      // Initial load
      setItems(query.data.items);
    } else {
      // Load more - append new items
      setItems((prev) => [...prev, ...query.data.items]);
    }

    // Update ref
    continueTokenRef.current = continueToken;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.dataUpdatedAt]);

  // Reset items when queryKey changes (namespace/cluster change)
  useEffect(() => {
    setItems([]);
    continueTokenRef.current = undefined;
    setContinueToken(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(queryKey)]);

  // loadMore: update continueToken state, TanStack Query will re-fetch
  // (queryFn closure will have new continueToken on next render)
  const loadMore = () => {
    setContinueToken(query.data?.continue);
  };

  return {
    items,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    loadMore,
    hasMore: !!query.data?.continue,
    remaining: query.data?.remainingItemCount || 0,
    total: items.length + (query.data?.remainingItemCount || 0),
  };
}
