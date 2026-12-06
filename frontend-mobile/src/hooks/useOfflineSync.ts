import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { listPendingSyncQueue } from '@/db/offlineStore';
import { flushSyncQueue } from '@/services/syncEngine';

export function useOfflineSync() {
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncText, setLastSyncText] = useState<string | null>(null);
  const prevConnectedRef = useRef<boolean>(true);

  const refreshQueueCount = useCallback(() => {
    setPendingCount(listPendingSyncQueue().length);
  }, []);

  const triggerSync = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await flushSyncQueue();
      refreshQueueCount();
      if (result.synced > 0 || result.failed > 0) {
        setLastSyncText(
          `Synced ${result.synced} item(s)${result.failed > 0 ? `, ${result.failed} failed` : ''}`
        );
      }
      return result;
    } finally {
      setSyncing(false);
    }
  }, [refreshQueueCount]);

  useEffect(() => {
    refreshQueueCount();
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected);
      setIsConnected(online);
      if (online && (!prevConnectedRef.current || listPendingSyncQueue().length > 0)) {
        triggerSync();
      }
      prevConnectedRef.current = online;
    });
    return () => unsubscribe();
  }, [refreshQueueCount, triggerSync]);

  return {
    isConnected,
    pendingCount,
    syncing,
    lastSyncText,
    refreshQueueCount,
    triggerSync
  };
}
