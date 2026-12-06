import { Pressable, StyleSheet, Text, View } from 'react-native';

interface SyncStatusBannerProps {
  isConnected: boolean;
  pendingCount: number;
  syncing: boolean;
  lastSyncText: string | null;
  onSyncPress: () => void;
}

export default function SyncStatusBanner({
  isConnected,
  pendingCount,
  syncing,
  lastSyncText,
  onSyncPress
}: SyncStatusBannerProps) {
  return (
    <View style={[styles.banner, !isConnected && styles.bannerOffline]}>
      <View style={styles.textWrap}>
        <Text style={[styles.statusText, !isConnected && styles.offlineText]}>
          {isConnected
            ? 'Online • Cloud Sync Active'
            : 'Offline • Changes saved to SQLite queue'}
        </Text>
        {(pendingCount > 0 || lastSyncText) && (
          <Text style={styles.metaText}>
            {pendingCount > 0 ? `${pendingCount} pending sync • ` : ''}
            {lastSyncText || ''}
          </Text>
        )}
      </View>

      {pendingCount > 0 && isConnected && (
        <Pressable
          style={styles.syncBtn}
          disabled={syncing}
          onPress={onSyncPress}
        >
          <Text style={styles.syncBtnText}>{syncing ? 'Syncing...' : 'Sync Now'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ccfbf1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14
  },
  bannerOffline: {
    backgroundColor: '#fef3c7'
  },
  textWrap: {
    flex: 1,
    paddingRight: 8
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#115e59'
  },
  offlineText: {
    color: '#92400e'
  },
  metaText: {
    marginTop: 2,
    fontSize: 11,
    color: '#334155'
  },
  syncBtn: {
    backgroundColor: '#0f766e',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6
  },
  syncBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700'
  }
});
