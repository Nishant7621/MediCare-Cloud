export type UserRole = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  specialization?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  expiresIn?: number;
}

export interface AuthSession {
  user: AuthUser;
  tokens: AuthTokens;
}
