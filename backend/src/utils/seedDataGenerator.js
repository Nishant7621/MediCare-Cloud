const SPECIALIZATIONS = [
  'Cardiology',
  'Dermatology',
  'Orthopedics',
  'Pediatrics',
  'Neurology',
  'General Medicine'
];

const STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

const REASONS = [
  'Annual wellness checkup',
  'Persistent migraine evaluation',
  'Blood pressure follow-up',
  'Skin allergy consultation',
  'Joint mobility pain assessment',
  'Pediatric immunization review'
];

const formatDay = (offsetDays) => {
  const base = new Date('2026-12-01T09:00:00Z');
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
};

const buildSeedRecords = () => {
  const items = [];
  const doctors = [];
  const patients = [];
  const createdAt = new Date().toISOString();

  for (let d = 1; d <= 20; d += 1) {
    const doctorId = `doc-seed-${String(d).padStart(3, '0')}`;
    const specialization = SPECIALIZATIONS[d % SPECIALIZATIONS.length];
    const doctorName = `Dr. Seed Doctor ${d}`;
    doctors.push({ doctorId, doctorName, specialization });

    items.push({
      PK: `USER#${doctorId}`,
      SK: 'PROFILE',
      GSI1PK: 'ROLE#DOCTOR',
      GSI1SK: `USER#${createdAt}#${doctorId}`,
      GSI2PK: `EMAIL#doctor${d}@medicare-seed.local`,
      GSI2SK: `USER#${doctorId}`,
      entityType: 'USER',
      userId: doctorId,
      email: `doctor${d}@medicare-seed.local`,
      fullName: doctorName,
      role: 'DOCTOR',
      specialization,
      verified: true,
      createdAt,
      updatedAt: createdAt
    });
  }

  for (let p = 1; p <= 30; p += 1) {
    const patientId = `pat-seed-${String(p).padStart(3, '0')}`;
    const patientName = `Patient Seed ${p}`;
    patients.push({ patientId, patientName, patientEmail: `patient${p}@medicare-seed.local` });

    items.push({
      PK: `USER#${patientId}`,
      SK: 'PROFILE',
      GSI1PK: 'ROLE#PATIENT',
      GSI1SK: `USER#${createdAt}#${patientId}`,
      GSI2PK: `EMAIL#patient${p}@medicare-seed.local`,
      GSI2SK: `USER#${patientId}`,
      entityType: 'USER',
      userId: patientId,
      email: `patient${p}@medicare-seed.local`,
      fullName: patientName,
      role: 'PATIENT',
      specialization: null,
      verified: true,
      createdAt,
      updatedAt: createdAt
    });
  }

  for (let s = 1; s <= 200; s += 1) {
    const doc = doctors[s % doctors.length];
    const date = formatDay(s % 14);
    const slotId = `SLT-SEED-${String(s).padStart(4, '0')}`;
    const hour = 9 + (s % 8);
    const startTime = `${String(hour).padStart(2, '0')}:00`;
    const endTime = `${String(hour).padStart(2, '0')}:30`;

    items.push({
      PK: `DOCTOR#${doc.doctorId}`,
      SK: `SLOT#${date}#${slotId}`,
      GSI1PK: 'ENTITY#SLOT',
      GSI1SK: `${date}#AVAILABLE#${slotId}`,
      GSI2PK: 'ENTITY#SLOT_ALL',
      GSI2SK: `${date}#${slotId}`,
      entityType: 'DOCTOR_SLOT',
      slotId,
      doctorId: doc.doctorId,
      doctorName: doc.doctorName,
      specialization: doc.specialization,
      date,
      startTime,
      endTime,
      consultationFee: 500 + (s % 5) * 150,
      status: 'AVAILABLE',
      searchKey: `${doc.doctorName} ${doc.specialization} ${date}`.toLowerCase(),
      createdAt
    });
  }

  for (let a = 1; a <= 650; a += 1) {
    const doc = doctors[a % doctors.length];
    const pat = patients[a % patients.length];
    const status = STATUSES[a % STATUSES.length];
    const date = formatDay(a % 14);
    const appointmentId = `APT-SEED-${String(a).padStart(4, '0')}`;
    const reason = REASONS[a % REASONS.length];
    const hour = 9 + (a % 8);
    const startTime = `${String(hour).padStart(2, '0')}:00`;
    const endTime = `${String(hour).padStart(2, '0')}:30`;
    const searchKey = `${appointmentId} ${pat.patientName} ${doc.doctorName} ${doc.specialization} ${reason}`.toLowerCase();

    items.push({
      PK: `APPT#${appointmentId}`,
      SK: 'META',
      GSI1PK: 'ENTITY#APPT',
      GSI1SK: `${date}#${status}#${appointmentId}`,
      GSI2PK: `PATIENT#${pat.patientId}`,
      GSI2SK: `${date}#${appointmentId}`,
      entityType: 'APPOINTMENT',
      appointmentId,
      patientId: pat.patientId,
      patientName: pat.patientName,
      patientEmail: pat.patientEmail,
      doctorId: doc.doctorId,
      doctorName: doc.doctorName,
      specialization: doc.specialization,
      slotId: `SLT-SEED-REF-${a}`,
      date,
      startTime,
      endTime,
      reason,
      feeAmount: 650,
      paymentStatus: status === 'CANCELLED' ? 'REFUNDED' : status === 'PENDING' ? 'UNPAID' : 'PAID',
      status,
      searchKey,
      createdAt,
      updatedAt: createdAt
    });

    if (a <= 150) {
      items.push({
        PK: `APPT#${appointmentId}`,
        SK: 'PRESCRIPTION',
        GSI1PK: `PATIENT_RX#${pat.patientId}`,
        GSI1SK: `${createdAt}#${appointmentId}`,
        entityType: 'PRESCRIPTION',
        appointmentId,
        doctorId: doc.doctorId,
        patientId: pat.patientId,
        diagnosis: `Clinical follow-up assessment #${a}`,
        medications: [{ name: 'Vitamin D3', dosage: '60000 IU weekly', durationDays: 30 }],
        instructions: 'Follow balanced diet and hydration',
        createdAt,
        updatedAt: createdAt
      });
    }
  }

  return items;
};

module.exports = {
  buildSeedRecords
};
