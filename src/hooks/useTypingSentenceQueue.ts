import { useCallback, useEffect, useRef, useState } from 'react';
import type { AISettings, TypingSentence } from '../types';
import {
  generateTypingSentenceBatchWithService,
  type TypingBatchRequest,
} from '../services/typingSentenceService';

const INITIAL_BATCH_SIZE = 12;
const REFILL_THRESHOLD = 4;

interface UseTypingSentenceQueueParams {
  buildRequest: () => TypingBatchRequest;
  settings: AISettings;
  /** Fingerprint of active sources/focus so lobby buffer stays fresh when user toggles lists */
  contextFingerprint: string;
  isPlaying: boolean;
}

export function useTypingSentenceQueue({
  buildRequest,
  settings,
  contextFingerprint,
  isPlaying,
}: UseTypingSentenceQueueParams) {
  const [queue, setQueue] = useState<TypingSentence[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [isRefilling, setIsRefilling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const queueRef = useRef<TypingSentence[]>([]);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const lastFingerprintRef = useRef(contextFingerprint);

  const fetchBatch = useCallback(
    async (mode: 'initial' | 'background'): Promise<TypingSentence[]> => {
      if (inFlightRef.current) return queueRef.current;
      inFlightRef.current = true;
      setError(null);
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefilling(true);

      try {
        const req = buildRequest();
        const batch = await generateTypingSentenceBatchWithService(
          { ...req, count: INITIAL_BATCH_SIZE },
          settings
        );
        setQueue((prev) => {
          const merged = [...prev, ...batch];
          queueRef.current = merged;
          return merged;
        });
        return batch;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to generate typing sentences. Please try again.';
        setError(msg);
        return [];
      } finally {
        inFlightRef.current = false;
        setIsInitialLoading(false);
        setIsRefilling(false);
      }
    },
    [buildRequest, settings]
  );

  /** Ensure we have a pre-generated buffer of sentences ready before starting the countdown timer */
  const ensureInitialBuffer = useCallback(async (): Promise<TypingSentence[]> => {
    if (queueRef.current.length >= 6) {
      return queueRef.current;
    }
    await fetchBatch('initial');
    return queueRef.current;
  }, [fetchBatch]);

  /** Immediately pop the front sentence (0ms delay) and silently refill in background if <= 4 left */
  const advanceSentence = useCallback((): TypingSentence | null => {
    const current = queueRef.current;
    if (current.length === 0) {
      void fetchBatch('background');
      return null;
    }
    const nextQueue = current.slice(1);
    queueRef.current = nextQueue;
    setQueue(nextQueue);

    if (nextQueue.length <= REFILL_THRESHOLD) {
      void fetchBatch('background');
    }
    return nextQueue[0] ?? null;
  }, [fetchBatch]);

  /** Force-refresh the pre-generated buffer (e.g., after changing settings or clicking Refresh) */
  const refreshBuffer = useCallback(async () => {
    queueRef.current = [];
    setQueue([]);
    await fetchBatch('initial');
  }, [fetchBatch]);

  // If the user changes active books/focus while NOT playing, clear stale queue so next start/prefetch uses new settings
  useEffect(() => {
    if (lastFingerprintRef.current !== contextFingerprint) {
      lastFingerprintRef.current = contextFingerprint;
      if (!isPlaying && !inFlightRef.current) {
        queueRef.current = [];
        setQueue([]);
      }
    }
  }, [contextFingerprint, isPlaying]);

  return {
    queue,
    currentSentence: queue[0] ?? null,
    bufferedCount: queue.length,
    isInitialLoading,
    isRefilling,
    error,
    ensureInitialBuffer,
    advanceSentence,
    refreshBuffer,
  };
}
