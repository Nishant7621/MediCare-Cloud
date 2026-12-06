import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Link } from 'expo-router';
import { clearMobileSession, getMobileSession } from '@/db/sessionStore';
import { AuthSession } from '@/types/auth';

export default function MobileHomeScreen() {
  const [isConnected, setIsConnected] = useState<boolean | null>(true);
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    setSession(getMobileSession());
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsConnected(state.isConnected);
    });
    return () => unsubscribe();
  }, []);

  return (
    <View style={styles.container}>
      <Text style={[styles.badge, !isConnected && styles.badgeOffline]}>
        {isConnected ? 'Online • Sync Active' : 'Offline Mode • Local SQLite Queue'}
      </Text>
      <Text style={styles.title}>MediCare Cloud</Text>
      <Text style={styles.subtitle}>
        Doctor Appointments, Private S3 Clinical Reports &amp; Offline-First Sync
      </Text>

      {session ? (
        <View style={styles.card}>
          <Text style={styles.roleTag}>{session.user.role}</Text>
          <Text style={styles.userEmail}>{session.user.fullName || session.user.email}</Text>
          <Pressable
            style={styles.logoutBtn}
            onPress={() => {
              clearMobileSession();
              setSession(null);
            }}
          >
            <Text style={styles.logoutText}>Sign Out</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.authActions}>
          <Link href="/login" style={styles.primaryBtn}>
            Login with Email + OTP
          </Link>
          <Link href="/register" style={styles.secondaryBtn}>
            Create Account
          </Link>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', padding: 24, justifyContent: 'center' },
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
  badgeOffline: { backgroundColor: '#fef3c7', color: '#92400e' },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  subtitle: { marginTop: 8, fontSize: 15, color: '#475569', lineHeight: 22 },
  card: {
    marginTop: 24,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  roleTag: { fontSize: 11, fontWeight: '700', color: '#0f766e', marginBottom: 4 },
  userEmail: { fontSize: 16, fontWeight: '600', color: '#0f172a', marginBottom: 12 },
  logoutBtn: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center'
  },
  logoutText: { color: '#334155', fontWeight: '600' },
  authActions: { marginTop: 24, gap: 12 },
  primaryBtn: {
    backgroundColor: '#0f766e',
    color: '#ffffff',
    textAlign: 'center',
    paddingVertical: 14,
    borderRadius: 8,
    fontWeight: '700'
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    textAlign: 'center',
    paddingVertical: 14,
    borderRadius: 8,
    fontWeight: '600'
  }
});
