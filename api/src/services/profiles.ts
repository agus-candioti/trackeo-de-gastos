import type { HttpRequest } from '@azure/functions';

export const profiles = ['agustin', 'pauli'] as const;
export type Profile = typeof profiles[number];
export type Scope = Profile | 'household';
export const isProfile = (value: unknown): value is Profile => profiles.includes(value as Profile);
// Old rows belong to Agustín. The owner column remains the beneficiary.
export const rowProfile = (row: unknown[], column: number): unknown => row[column] || 'agustin';
export const matchesProfile = (row: unknown[], column: number, profile: Profile) => rowProfile(row, column) === profile;
export function requestedProfile(req: HttpRequest): Profile | null {
  const value = req.query.get('profile') ?? 'agustin';
  return isProfile(value) ? value : null;
}
// SWA authenticates requests using the existing financeowner route role.
// This is audit metadata, not a client-controlled authorization decision.
export function actor(req: HttpRequest): string {
  try {
    const principal = JSON.parse(Buffer.from(req.headers.get('x-ms-client-principal') ?? '', 'base64').toString('utf8'));
    if (principal.userId && principal.identityProvider) return `${principal.identityProvider}:${principal.userId}`;
  } catch { /* Local development has no SWA principal. */ }
  return 'local';
}
export const validMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const validAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= .01 && v <= Number.MAX_SAFE_INTEGER / 100;
export const round = (n: number) => Math.round(n * 100) / 100;
