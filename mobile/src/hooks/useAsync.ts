import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/api";

/** Load data on mount (and when `deps` change), with pull-to-refresh and retry. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;
  const seq = useRef(0);

  const run = useCallback(async (mode: "load" | "refresh") => {
    const id = ++seq.current;
    if (mode === "load") setLoading(true);
    else setRefreshing(true);
    try {
      const result = await loadRef.current();
      if (id !== seq.current) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (id !== seq.current) return;
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void run("load");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return {
    data,
    setData,
    error,
    loading,
    refreshing,
    refresh: useCallback(() => run("refresh"), [run]),
    retry: useCallback(() => run("load"), [run]),
  };
}
