import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { getMobileSession, saveMobileSession } from '@/db/sessionStore';
import { mobileApiRequest } from '@/services/api';
import { AuthSession } from '@/types/auth';

export default function MobileLoginScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sessionToken, setSessionToken] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getMobileSession()) {
      router.replace('/');
    }
  }, [router]);

  const handleSuccess = (authData: AuthSession) => {
    saveMobileSession(authData);
    router.replace('/');
  };

  const startOtpLogin = async () => {
    setLoading(true);
    try {
      const res = await mobileApiRequest<{ data: { session: string } }>('/api/v1/auth/login-otp/start', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() })
      });
      setSessionToken(res.data.session);
      setOtpSent(true);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtpLogin = async () => {
    setLoading(true);
    try {
      const res = await mobileApiRequest<{ data: AuthSession }>('/api/v1/auth/login-otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), session: sessionToken, otp: otp.trim() })
      });
      handleSuccess(res.data);
    } catch (err) {
      Alert.alert('OTP Failed', err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  const loginPassword = async () => {
    setLoading(true);
    try {
      const res = await mobileApiRequest<{ data: AuthSession }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password })
      });
      handleSuccess(res.data);
    } catch (err) {
      Alert.alert('Login Failed', err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.toggleRow}>
        <Pressable
          style={[styles.toggleBtn, mode === 'otp' && styles.toggleActive]}
          onPress={() => setMode('otp')}
        >
          <Text style={styles.toggleText}>Email + OTP</Text>
        </Pressable>
        <Pressable
          style={[styles.toggleBtn, mode === 'password' && styles.toggleActive]}
          onPress={() => setMode('password')}
        >
          <Text style={styles.toggleText}>Password</Text>
        </Pressable>
      </View>

      <Text style={styles.heading}>MediCare Mobile Sign In</Text>

      <TextInput
        style={styles.input}
        placeholder="Email address"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      {mode === 'otp' ? (
        !otpSent ? (
          <Pressable style={styles.primaryBtn} onPress={startOtpLogin} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send Login OTP</Text>}
          </Pressable>
        ) : (
          <>
            <TextInput
              style={styles.input}
              placeholder="Enter 6-digit OTP"
              keyboardType="number-pad"
              maxLength={6}
              value={otp}
              onChangeText={setOtp}
            />
            <Pressable style={styles.primaryBtn} onPress={verifyOtpLogin} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verify OTP & Sign In</Text>}
            </Pressable>
          </>
        )
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <Pressable style={styles.primaryBtn} onPress={loginPassword} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Sign In</Text>}
          </Pressable>
        </>
      )}

      <Link href="/register" style={styles.link}>
        New user? Register with Email + OTP
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: 'center', backgroundColor: '#f8fafc' },
  toggleRow: { flexDirection: 'row', backgroundColor: '#e2e8f0', borderRadius: 8, padding: 4, marginBottom: 20 },
  toggleBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6 },
  toggleActive: { backgroundColor: '#ffffff' },
  toggleText: { fontWeight: '600', color: '#0f172a', fontSize: 13 },
  heading: { fontSize: 22, fontWeight: '700', color: '#0f172a', marginBottom: 16 },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    fontSize: 15
  },
  primaryBtn: {
    backgroundColor: '#0f766e',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4
  },
  btnText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  link: { marginTop: 18, color: '#0f766e', textAlign: 'center', fontWeight: '600' }
});
