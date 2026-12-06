import { getMobileSession } from '@/db/sessionStore';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:4000';

export async function mobileApiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const session = getMobileSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {})
  };

  if (session?.tokens?.idToken) {
    headers.Authorization = `Bearer ${session.tokens.idToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || `HTTP ${response.status}`);
  }
  return data as T;
}
