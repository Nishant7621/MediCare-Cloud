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
import * as DocumentPicker from 'expo-document-picker';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import SyncStatusBanner from '@/components/SyncStatusBanner';
import { getMobileSession } from '@/db/sessionStore';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { mobileApiRequest } from '@/services/api';
import {
  fetchAppointmentsWithCache,
  updateStatusOfflineFirst,
  uploadMobileReport
} from '@/services/syncEngine';
import { Appointment, AppointmentStatus } from '@/types/appointments';
import { AuthSession } from '@/types/auth';

const FILTERS: Array<AppointmentStatus | ''> = ['', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

export default function MobileAppointmentsScreen() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | ''>('');
  const [items, setItems] = useState<Appointment[]>([]);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rxApptId, setRxApptId] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');

  const { isConnected, pendingCount, syncing, lastSyncText, refreshQueueCount, triggerSync } =
    useOfflineSync();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetchAppointmentsWithCache(statusFilter);
      setItems(result.items);
      setFromCache(result.fromCache);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const active = getMobileSession();
    if (!active) {
      router.replace('/login');
      return;
    }
    setSession(active);
    loadData();
  }, [router, loadData]);

  const handleStatusUpdate = async (appt: Appointment, nextStatus: AppointmentStatus) => {
    try {
      const res = await updateStatusOfflineFirst({
        isOnline: isConnected,
        appointment: appt,
        status: nextStatus
      });
      refreshQueueCount();
      if (res.queued) {
        Alert.alert('Queued Offline', `${appt.appointmentId} -> ${nextStatus} will sync automatically.`);
      }
      loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleUploadReport = async (appointmentId: string) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png'],
        copyToCacheDirectory: true
      });
      if (result.canceled || !result.assets?.[0]) return;

      const file = result.assets[0];
      if (file.size && file.size > 5 * 1024 * 1024) {
        Alert.alert('Too Large', 'Medical report must be <= 5 MB.');
        return;
      }

      await uploadMobileReport({
        appointmentId,
        uri: file.uri,
        name: file.name || 'report.pdf',
        mimeType: file.mimeType || 'application/pdf'
      });
      Alert.alert('Uploaded', 'Private S3 medical report uploaded cleanly.');
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Unable to upload report');
    }
  };

  const handleViewReports = async (appointmentId: string) => {
    try {
      const listRes = await mobileApiRequest<{
        data: { items: Array<{ reportId: string; fileName: string }> };
      }>(`/api/v1/appointments/${appointmentId}/reports`);

      if (!listRes.data.items.length) {
        Alert.alert('No Reports', 'No medical reports uploaded for this appointment.');
        return;
      }

      const first = listRes.data.items[0];
      const dlRes = await mobileApiRequest<{ data: { downloadUrl: string } }>(
        `/api/v1/appointments/${appointmentId}/reports/${first.reportId}/download`
      );
      await Linking.openURL(dlRes.data.downloadUrl);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not fetch report link');
    }
  };

  const handleSaveRx = async () => {
    if (!rxApptId || !diagnosis.trim() || !medName.trim()) {
      Alert.alert('Validation', 'Diagnosis and medicine name are required.');
      return;
    }
    try {
      await mobileApiRequest(`/api/v1/appointments/${rxApptId}/prescription`, {
        method: 'POST',
        body: JSON.stringify({
          diagnosis: diagnosis.trim(),
          medications: [{ name: medName.trim(), dosage: dosage.trim() || '1 tab daily', durationDays: 5 }]
        })
      });
      setRxApptId(null);
      setDiagnosis('');
      setMedName('');
      setDosage('');
      Alert.alert('Saved', 'Digital prescription issued.');
      loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to issue prescription');
    }
  };

  const role = session?.user.role;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SyncStatusBanner
        isConnected={isConnected}
        pendingCount={pendingCount}
        syncing={syncing}
        lastSyncText={lastSyncText}
        onSyncPress={async () => {
          await triggerSync();
          loadData();
        }}
      />

      {fromCache && (
        <View style={styles.cacheNote}>
          <Text style={styles.cacheNoteText}>
            Showing locally cached SQLite appointments (offline fallback).
          </Text>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        {FILTERS.map((f) => (
          <Pressable
            key={f || 'ALL'}
            onPress={() => setStatusFilter(f)}
            style={[styles.chip, statusFilter === f && styles.chipActive]}
          >
            <Text style={[styles.chipText, statusFilter === f && styles.chipTextActive]}>
              {f || 'ALL'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {rxApptId && (
        <View style={styles.rxCard}>
          <Text style={styles.rxTitle}>Issue Prescription ({rxApptId})</Text>
          <TextInput
            style={styles.input}
            placeholder="Diagnosis"
            value={diagnosis}
            onChangeText={setDiagnosis}
          />
          <TextInput
            style={styles.input}
            placeholder="Medicine name"
            value={medName}
            onChangeText={setMedName}
          />
          <TextInput
            style={styles.input}
            placeholder="Dosage (e.g. 5mg OD)"
            value={dosage}
            onChangeText={setDosage}
          />
          <View style={styles.rowBtns}>
            <Pressable style={styles.primaryBtn} onPress={handleSaveRx}>
              <Text style={styles.primaryBtnText}>Save Rx</Text>
            </Pressable>
            <Pressable style={styles.secondaryBtn} onPress={() => setRxApptId(null)}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#0f766e" style={{ marginTop: 24 }} />
      ) : items.length === 0 ? (
        <Text style={styles.empty}>No appointments found.</Text>
      ) : (
        items.map((appt) => (
          <View key={appt.appointmentId} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.apptId}>{appt.appointmentId}</Text>
              <Text style={styles.statusPill}>
                {appt.status} {appt.isOfflinePending ? '(QUEUED)' : ''}
              </Text>
            </View>
            <Text style={styles.doctorName}>{appt.doctorName}</Text>
            <Text style={styles.meta}>
              {appt.date} • {appt.startTime} • {appt.paymentStatus || 'UNPAID'} (INR {appt.feeAmount})
            </Text>
            <Text style={styles.reason}>{appt.reason}</Text>

            <View style={styles.actions}>
              {role === 'DOCTOR' && appt.status === 'PENDING' && (
                <Pressable
                  style={styles.primaryBtn}
                  onPress={() => handleStatusUpdate(appt, 'CONFIRMED')}
                >
                  <Text style={styles.primaryBtnText}>Confirm</Text>
                </Pressable>
              )}

              {role === 'DOCTOR' && appt.status !== 'CANCELLED' && (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => setRxApptId(appt.appointmentId)}
                >
                  <Text style={styles.secondaryBtnText}>Add Rx</Text>
                </Pressable>
              )}

              {role === 'PATIENT' && isConnected && (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => handleUploadReport(appt.appointmentId)}
                >
                  <Text style={styles.secondaryBtnText}>Upload Report</Text>
                </Pressable>
              )}

              {isConnected && (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => handleViewReports(appt.appointmentId)}
                >
                  <Text style={styles.secondaryBtnText}>Open Report</Text>
                </Pressable>
              )}

              {(role === 'PATIENT' || role === 'ADMIN') &&
                (appt.status === 'PENDING' || appt.status === 'CONFIRMED') && (
                  <Pressable
                    style={styles.cancelBtn}
                    onPress={() => handleStatusUpdate(appt, 'CANCELLED')}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </Pressable>
                )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#f8fafc', flexGrow: 1 },
  cacheNote: {
    backgroundColor: '#e0f2fe',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12
  },
  cacheNoteText: { color: '#0369a1', fontSize: 12, fontWeight: '600' },
  filterRow: { flexDirection: 'row', marginBottom: 14, maxHeight: 40 },
  chip: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginRight: 8
  },
  chipActive: { backgroundColor: '#0f766e', borderColor: '#0f766e' },
  chipText: { fontSize: 12, color: '#334155', fontWeight: '600' },
  chipTextActive: { color: '#ffffff' },
  rxCard: {
    backgroundColor: '#ffffff',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#0284c7',
    marginBottom: 14
  },
  rxTitle: { fontSize: 14, fontWeight: '700', marginBottom: 8, color: '#0f172a' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    backgroundColor: '#ffffff'
  },
  rowBtns: { flexDirection: 'row', gap: 8 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  apptId: { fontWeight: '700', color: '#0f172a', fontSize: 13 },
  statusPill: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f766e',
    backgroundColor: '#ccfbf1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999
  },
  doctorName: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  meta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  reason: { fontSize: 13, color: '#334155', marginTop: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  primaryBtn: {
    backgroundColor: '#0f766e',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  primaryBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8
  },
  secondaryBtnText: { color: '#0f172a', fontSize: 12, fontWeight: '600' },
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#fecdd3',
    backgroundColor: '#fff1f2',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8
  },
  cancelBtnText: { color: '#be123c', fontSize: 12, fontWeight: '600' },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 28 }
});
