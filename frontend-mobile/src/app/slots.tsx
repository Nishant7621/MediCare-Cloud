import { useCallback, useEffect, useState } from 'react';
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
import { useRouter } from 'expo-router';
import SyncStatusBanner from '@/components/SyncStatusBanner';
import { getMobileSession } from '@/db/sessionStore';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { mobileApiRequest } from '@/services/api';
import { bookAppointmentOfflineFirst, fetchSlotsWithCache } from '@/services/syncEngine';
import { DoctorSlot } from '@/types/appointments';
import { AuthSession } from '@/types/auth';

export default function MobileSlotsScreen() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [slots, setSlots] = useState<DoctorSlot[]>([]);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null);
  const [reason, setReason] = useState('');

  // Doctor slot publisher state
  const [date, setDate] = useState('2026-12-10');
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('11:30');
  const [fee, setFee] = useState('600');

  const { isConnected, pendingCount, syncing, lastSyncText, refreshQueueCount, triggerSync } =
    useOfflineSync();

  const loadSlots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSlotsWithCache();
      setSlots(res.items);
      setFromCache(res.fromCache);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const active = getMobileSession();
    if (!active) {
      router.replace('/login');
      return;
    }
    setSession(active);
    loadSlots();
  }, [router, loadSlots]);

  const handleBook = async () => {
    if (!selectedSlot || !reason.trim()) {
      Alert.alert('Validation', 'Please enter a consultation reason.');
      return;
    }
    try {
      const res = await bookAppointmentOfflineFirst({
        isOnline: isConnected,
        slot: selectedSlot,
        reason: reason.trim()
      });
      refreshQueueCount();
      setSelectedSlot(null);
      setReason('');
      Alert.alert(
        res.queued ? 'Saved Offline' : 'Booked',
        res.queued
          ? 'Booking queued in SQLite and will sync automatically when online.'
          : 'Appointment slot booked!'
      );
      router.push('/appointments');
    } catch (err) {
      Alert.alert('Booking Failed', err instanceof Error ? err.message : 'Unable to book slot');
    }
  };

  const handleCreateSlot = async () => {
    try {
      await mobileApiRequest('/api/v1/appointments/slots', {
        method: 'POST',
        body: JSON.stringify({
          date,
          startTime,
          endTime,
          consultationFee: Number(fee) || 500
        })
      });
      Alert.alert('Published', `Slot ${date} (${startTime}-${endTime}) created.`);
      loadSlots();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to publish slot');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SyncStatusBanner
        isConnected={isConnected}
        pendingCount={pendingCount}
        syncing={syncing}
        lastSyncText={lastSyncText}
        onSyncPress={async () => {
          await triggerSync();
          loadSlots();
        }}
      />

      {session?.user.role === 'DOCTOR' && (
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>Publish Doctor Slot</Text>
          <TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
          <View style={styles.row}>
            <TextInput style={[styles.input, styles.half]} value={startTime} onChangeText={setStartTime} placeholder="Start (11:00)" />
            <TextInput style={[styles.input, styles.half]} value={endTime} onChangeText={setEndTime} placeholder="End (11:30)" />
          </View>
          <TextInput style={styles.input} value={fee} onChangeText={setFee} keyboardType="numeric" placeholder="Consultation Fee (INR)" />
          <Pressable style={styles.primaryBtn} onPress={handleCreateSlot}>
            <Text style={styles.primaryBtnText}>Publish Slot</Text>
          </Pressable>
        </View>
      )}

      {selectedSlot && (
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>
            Confirm Booking: {selectedSlot.doctorName} ({selectedSlot.date} {selectedSlot.startTime})
          </Text>
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder="Reason for visit (e.g. Annual ECG review)"
          />
          <View style={styles.row}>
            <Pressable style={styles.primaryBtn} onPress={handleBook}>
              <Text style={styles.primaryBtnText}>Confirm Booking</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={() => setSelectedSlot(null)}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}

      {fromCache && (
        <Text style={styles.cacheInfo}>Loaded cached doctor slots from SQLite.</Text>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#0f766e" style={{ marginTop: 24 }} />
      ) : slots.length === 0 ? (
        <Text style={styles.empty}>No available slots right now.</Text>
      ) : (
        slots.map((slot) => (
          <View key={slot.slotId} style={styles.slotCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.docName}>{slot.doctorName}</Text>
              <Text style={styles.meta}>
                {slot.specialization} • {slot.date} ({slot.startTime} - {slot.endTime})
              </Text>
              <Text style={styles.fee}>INR {slot.consultationFee}</Text>
            </View>
            {session?.user.role === 'PATIENT' && (
              <Pressable style={styles.primaryBtn} onPress={() => setSelectedSlot(slot)}>
                <Text style={styles.primaryBtnText}>Book</Text>
              </Pressable>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#f8fafc', flexGrow: 1 },
  formCard: {
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#0f766e',
    marginBottom: 14
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    backgroundColor: '#ffffff'
  },
  row: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
  cacheInfo: { fontSize: 12, color: '#0369a1', marginBottom: 10, fontWeight: '600' },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10
  },
  docName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 12, color: '#475569', marginTop: 2 },
  fee: { fontSize: 13, fontWeight: '700', color: '#0f766e', marginTop: 4 },
  primaryBtn: {
    backgroundColor: '#0f766e',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center'
  },
  primaryBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8
  },
  secondaryBtnText: { color: '#334155', fontSize: 12, fontWeight: '600' },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 }
});
