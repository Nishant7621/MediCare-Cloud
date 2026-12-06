const { z } = require('zod');

const APPOINTMENT_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
const SAFE_TEXT_REGEX = /^[^<>]*$/;

const createSlotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:MM'),
  consultationFee: z.number().min(100).max(50000).default(500)
});

const bookAppointmentSchema = z.object({
  doctorId: z.string().min(2).max(100),
  slotId: z.string().min(2).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  reason: z
    .string()
    .trim()
    .min(3, 'Reason must be at least 3 characters')
    .max(300)
    .regex(SAFE_TEXT_REGEX, 'HTML tags are not permitted in reason')
});

const updateStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'COMPLETED', 'CANCELLED']),
  notes: z
    .string()
    .trim()
    .max(300)
    .regex(SAFE_TEXT_REGEX, 'HTML tags are not permitted in notes')
    .optional()
});

const addPrescriptionSchema = z.object({
  diagnosis: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .regex(SAFE_TEXT_REGEX, 'HTML tags are not permitted in diagnosis'),
  medications: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100).regex(SAFE_TEXT_REGEX),
        dosage: z.string().trim().min(1).max(80).regex(SAFE_TEXT_REGEX),
        durationDays: z.number().int().min(1).max(365)
      })
    )
    .min(1, 'At least one medication is required')
    .max(20),
  instructions: z
    .string()
    .trim()
    .max(500)
    .regex(SAFE_TEXT_REGEX, 'HTML tags are not permitted in instructions')
    .optional()
});

const listQuerySchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  search: z.string().trim().max(80).regex(SAFE_TEXT_REGEX).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(1024).optional()
});

module.exports = {
  APPOINTMENT_STATUSES,
  createSlotSchema,
  bookAppointmentSchema,
  updateStatusSchema,
  addPrescriptionSchema,
  listQuerySchema
};
