const {
  registerSchema,
  verifyEmailOtpSchema,
  loginOtpStartSchema,
  loginOtpVerifySchema,
  loginPasswordSchema
} = require('../../backend/src/models/authSchemas');

describe('Auth & RBAC Input Validation Schemas', () => {
  test('Accepts valid PATIENT and DOCTOR registrations', () => {
    const patient = registerSchema.safeParse({
      email: 'Patient@Example.com',
      password: 'Password1',
      fullName: 'Aarav Sharma',
      role: 'PATIENT'
    });
    expect(patient.success).toBe(true);
    expect(patient.data.email).toBe('patient@example.com');

    const doctor = registerSchema.safeParse({
      email: 'doc@example.com',
      password: 'Password1',
      fullName: 'Dr. Meera Nair',
      role: 'DOCTOR',
      specialization: 'Cardiology'
    });
    expect(doctor.success).toBe(true);
  });

  test('Blocks privilege escalation via self-registering as ADMIN', () => {
    const adminAttempt = registerSchema.safeParse({
      email: 'attacker@example.com',
      password: 'Password1',
      fullName: 'Attacker',
      role: 'ADMIN'
    });
    expect(adminAttempt.success).toBe(false);
  });

  test('Rejects XSS scripts in fullName', () => {
    const xssAttempt = registerSchema.safeParse({
      email: 'user@example.com',
      password: 'Password1',
      fullName: '<script>alert(1)</script>',
      role: 'PATIENT'
    });
    expect(xssAttempt.success).toBe(false);
  });

  test('Validates 6-digit OTP formats strictly', () => {
    expect(verifyEmailOtpSchema.safeParse({ email: 'a@b.com', otp: '123456' }).success).toBe(true);
    expect(verifyEmailOtpSchema.safeParse({ email: 'a@b.com', otp: '1234' }).success).toBe(false);
    expect(verifyEmailOtpSchema.safeParse({ email: 'a@b.com', otp: 'abcdef' }).success).toBe(false);

    expect(loginOtpStartSchema.safeParse({ email: 'a@b.com' }).success).toBe(true);
    expect(
      loginOtpVerifySchema.safeParse({
        email: 'a@b.com',
        session: 'session-token-12345',
        otp: '654321'
      }).success
    ).toBe(true);

    expect(loginPasswordSchema.safeParse({ email: 'a@b.com', password: 'Password1' }).success).toBe(true);
  });
});
