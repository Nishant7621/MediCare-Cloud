import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

export default function MobileHomeScreen() {
  const [isConnected, setIsConnected] = useState<boolean | null>(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsConnected(state.isConnected);
    });
    return () => unsubscribe();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.badge}>
        {isConnected ? 'Online • Sync Active' : 'Offline Mode • Local SQLite Queue'}
      </Text>
      <Text style={styles.title}>MediCare Cloud</Text>
      <Text style={styles.subtitle}>
        Doctor Appointments, Private S3 Clinical Reports &amp; Offline-First Sync
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 24,
    justifyContent: 'center'
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#ccfbf1',
    color: '#115e59',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 14
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0f172a'
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    color: '#475569',
    lineHeight: 22
  }
});
