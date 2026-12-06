import {
  cacheAppointments,
  cacheSlots,
  enqueueSyncMutation,
  getCachedAppointments,
  getCachedSlots,
  listPendingSyncQueue,
  markSyncQueueFailed,
  removeSyncQueueItem,
  upsertCachedAppointment
} from '@/db/offlineStore';
import { getMobileSession } from '@/db/sessionStore';
import { API_BASE_URL, mobileApiRequest } from '@/services/api';
import { Appointment, AppointmentStatus, DoctorSlot } from '@/types/appointments';

export async function flushSyncQueue(): Promise<{ synced: number; failed: number }> {
  const pending = listPendingSyncQueue();
  let synced = 0;
  let failed = 0;

  for (const item of pending) {
    try {
      await mobileApiRequest(item.endpoint, {
        method: item.method,
        body: item.payload_json
      });
      removeSyncQueueItem(item.id);
      synced += 1;
    } catch (err) {
      markSyncQueueFailed(
        item.id,
        err instanceof Error ? err.message : 'Sync request rejected'
      );
      failed += 1;
    }
  }

  return { synced, failed };
}

export async function fetchAppointmentsWithCache(
  status?: AppointmentStatus | ''
): Promise<{ items: Appointment[]; fromCache: boolean }> {
  const params = new URLSearchParams({ limit: '25' });
  if (status) params.set('status', status);

  try {
    const res = await mobileApiRequest<{ data: { items: Appointment[] } }>(
      `/api/v1/appointments?${params.toString()}`
    );
    if (!status) {
      cacheAppointments(res.data.items);
    }
    return { items: res.data.items, fromCache: false };
  } catch {
    const cached = getCachedAppointments();
    const filtered = status ? cached.filter((a) => a.status === status) : cached;
    return { items: filtered, fromCache: true };
  }
}

export async function fetchSlotsWithCache(): Promise<{
  items: DoctorSlot[];
  fromCache: boolean;
}> {
  try {
    const res = await mobileApiRequest<{ data: { items: DoctorSlot[] } }>(
      '/api/v1/appointments/slots?limit=20'
    );
    cacheSlots(res.data.items);
    return { items: res.data.items, fromCache: false };
  } catch {
    return { items: getCachedSlots(), fromCache: true };
  }
}

export async function bookAppointmentOfflineFirst(params: {
  isOnline: boolean;
  slot: DoctorSlot;
  reason: string;
}): Promise<{ queued: boolean }> {
  const payload = {
    doctorId: params.slot.doctorId,
    slotId: params.slot.slotId,
    date: params.slot.date,
    reason: params.reason
  };

  if (params.isOnline) {
    try {
      await mobileApiRequest('/api/v1/appointments', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return { queued: false };
    } catch (err) {
      if (!(err instanceof TypeError)) {
        throw err;
      }
    }
  }

  const session = getMobileSession();
  const offlineId = `APT-OFFLINE-${Date.now().toString().slice(-6)}`;
  upsertCachedAppointment({
    appointmentId: offlineId,
    patientId: session?.user.userId || 'local-patient',
    patientName: session?.user.fullName || 'Offline Patient',
    doctorId: params.slot.doctorId,
    doctorName: params.slot.doctorName,
    specialization: params.slot.specialization,
    slotId: params.slot.slotId,
    date: params.slot.date,
    startTime: params.slot.startTime,
    endTime: params.slot.endTime,
    reason: params.reason,
    feeAmount: params.slot.consultationFee,
    paymentStatus: 'UNPAID',
    status: 'PENDING',
    isOfflinePending: true
  });

  enqueueSyncMutation({
    actionType: 'BOOK_APPOINTMENT',
    endpoint: '/api/v1/appointments',
    method: 'POST',
    payload
  });
  return { queued: true };
}

export async function updateStatusOfflineFirst(params: {
  isOnline: boolean;
  appointment: Appointment;
  status: AppointmentStatus;
  notes?: string;
}): Promise<{ queued: boolean }> {
  const endpoint = `/api/v1/appointments/${params.appointment.appointmentId}/status`;
  const payload = { status: params.status, notes: params.notes || '' };

  if (params.isOnline) {
    try {
      await mobileApiRequest(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      upsertCachedAppointment({
        ...params.appointment,
        status: params.status,
        notes: params.notes
      });
      return { queued: false };
    } catch (err) {
      if (!(err instanceof TypeError)) {
        throw err;
      }
    }
  }

  upsertCachedAppointment({
    ...params.appointment,
    status: params.status,
    notes: params.notes,
    isOfflinePending: true
  });

  enqueueSyncMutation({
    actionType: 'UPDATE_STATUS',
    endpoint,
    method: 'PATCH',
    payload
  });
  return { queued: true };
}

export async function uploadMobileReport(params: {
  appointmentId: string;
  uri: string;
  name: string;
  mimeType: string;
}): Promise<void> {
  const session = getMobileSession();
  const formData = new FormData();
  formData.append('report', {
    uri: params.uri,
    name: params.name,
    type: params.mimeType
  } as unknown as Blob);

  const response = await fetch(
    `${API_BASE_URL}/api/v1/appointments/${params.appointmentId}/reports`,
    {
      method: 'POST',
      headers: session?.tokens?.idToken
        ? { Authorization: `Bearer ${session.tokens.idToken}` }
        : undefined,
      body: formData
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || `Upload failed (${response.status})`);
  }
}
