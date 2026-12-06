export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface DoctorSlot {
  slotId: string;
  doctorId: string;
  doctorName: string;
  specialization: string;
  date: string;
  startTime: string;
  endTime: string;
  consultationFee: number;
  status: 'AVAILABLE' | 'BOOKED';
}

export interface Appointment {
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  specialization?: string;
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  feeAmount: number;
  paymentStatus?: 'UNPAID' | 'PAID' | 'FAILED' | 'REFUNDED';
  status: AppointmentStatus;
  notes?: string;
  isOfflinePending?: boolean;
}

export interface SyncQueueItem {
  id: number;
  action_type: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload_json: string;
  status: 'PENDING' | 'FAILED';
  error_msg?: string | null;
  created_at: string;
}
