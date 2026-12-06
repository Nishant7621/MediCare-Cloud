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
  patientEmail?: string;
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
}

export interface Medication {
  name: string;
  dosage: string;
  durationDays: number;
}

export interface Prescription {
  appointmentId: string;
  diagnosis: string;
  medications: Medication[];
  instructions?: string;
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
}
