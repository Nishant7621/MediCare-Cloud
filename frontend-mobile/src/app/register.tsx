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
import { getMobileSession } from '@/db/sessionStore';
import { mobileApiRequest } from '@/services/api';

export default function MobileRegisterScreen() {
  const router = useRouter();
  const [step, setStep] = useState<'register' | 'otp'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'PATIENT' | 'DOCTOR'>('PATIENT');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getMobileSession()) {
      router.replace('/');
    }
  }, [router]);

  const submitRegistration = async () => {
    setLoading(true);
    try {
      await mobileApiRequest('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName: fullName.trim(), email: email.trim(), password, role })
      });
      setStep('otp');
    } catch (err) {
      Alert.alert('Registration Failed', err instanceof Error ? err.message : 'Unable to register');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setLoading(true);
    try {
      await mobileApiRequest('/api/v1/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), otp: otp.trim() })
      });
      Alert.alert('Verified', 'Email confirmed! You can now sign in.');
      router.replace('/login');
    } catch (err) {
      Alert.alert('Verification Failed', err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>
        {step === 'register' ? 'Create Account' : 'Verify Email OTP'}
      </Text>

      {step === 'register' ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="Full Name"
            value={fullName}
            onChangeText={setFullName}
          />
          <TextInput
            style={styles.input}
            placeholder="Email Address"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <View style={styles.roleRow}>
            {(['PATIENT', 'DOCTOR'] as const).map((r) => (
              <Pressable
                key={r}
                style={[styles.roleBtn, role === r && styles.roleActive]}
                onPress={() => setRole(r)}
              >
                <Text style={[styles.roleText, role === r && styles.roleTextActive]}>{r}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.input}
            placeholder="Password (min 8, upper+lower+number)"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <Pressable style={styles.primaryBtn} onPress={submitRegistration} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Register & Send OTP</Text>}
          </Pressable>
        </>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="6-digit Email OTP"
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={setOtp}
          />
          <Pressable style={styles.primaryBtn} onPress={verifyOtp} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Confirm OTP</Text>}
          </Pressable>
        </>
      )}

      <Link href="/login" style={styles.link}>
        Back to Login
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: 'center', backgroundColor: '#f8fafc' },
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
  roleRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  roleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    backgroundColor: '#fff'
  },
  roleActive: { borderColor: '#0f766e', backgroundColor: '#ccfbf1' },
  roleText: { fontWeight: '600', color: '#475569' },
  roleTextActive: { color: '#0f766e' },
  primaryBtn: { backgroundColor: '#0f766e', borderRadius: 8, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  link: { marginTop: 18, color: '#0f766e', textAlign: 'center', fontWeight: '600' }
});
