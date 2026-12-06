const {
  createSlotSchema,
  bookAppointmentSchema,
  updateStatusSchema,
  addPrescriptionSchema,
  listQuerySchema
} = require('../../backend/src/models/appointmentSchemas');

describe('Appointment, Slot & Prescription Validation Schemas', () => {
  test('Validates doctor slot creation', () => {
    const ok = createSlotSchema.safeParse({
      date: '2026-12-10',
      startTime: '10:30',
      endTime: '11:00',
      consultationFee: 750
    });
    expect(ok.success).toBe(true);

    const badDate = createSlotSchema.safeParse({
      date: '10/12/2026',
      startTime: '10:30',
      endTime: '11:00'
    });
    expect(badDate.success).toBe(false);
  });

  test('Blocks XSS payloads in booking reason, notes, and diagnosis', () => {
    const xssBook = bookAppointmentSchema.safeParse({
      doctorId: 'doc-1',
      slotId: 'slot-1',
      date: '2026-12-10',
      reason: '<img src=x onerror=alert(1)>'
    });
    expect(xssBook.success).toBe(false);

    const xssRx = addPrescriptionSchema.safeParse({
      diagnosis: '<script>steal()</script>',
      medications: [{ name: 'Paracetamol', dosage: '500mg BD', durationDays: 5 }]
    });
    expect(xssRx.success).toBe(false);
  });

  test('Validates prescription medications and query pagination bounds', () => {
    const validRx = addPrescriptionSchema.safeParse({
      diagnosis: 'Seasonal viral fever',
      medications: [{ name: 'Paracetamol', dosage: '500mg twice daily', durationDays: 5 }],
      instructions: 'Take after meals with warm water'
    });
    expect(validRx.success).toBe(true);

    const validQuery = listQuerySchema.safeParse({
      status: 'CONFIRMED',
      search: 'Cardiology',
      limit: '25'
    });
    expect(validQuery.success).toBe(true);
    expect(validQuery.data.limit).toBe(25);

    const oversizeLimit = listQuerySchema.safeParse({ limit: 500 });
    expect(oversizeLimit.success).toBe(false);

    const validStatus = updateStatusSchema.safeParse({ status: 'CONFIRMED', notes: 'Confirmed on time' });
    expect(validStatus.success).toBe(true);
  });
});
