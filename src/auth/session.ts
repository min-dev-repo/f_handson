export interface Session {
  readonly id: string;
  readonly userId: string;
  /** Epoch milliseconds at which the session was issued. */
  readonly issuedAt: number;
  /** Epoch milliseconds at which the session stops being valid (exclusive). */
  readonly expiresAt: number;
}

export type SessionInvalidReason = 'MISSING' | 'MALFORMED' | 'NOT_YET_VALID' | 'EXPIRED';

export type SessionValidationResult =
  | { readonly valid: true; readonly session: Session; readonly remainingMs: number }
  | { readonly valid: false; readonly reason: SessionInvalidReason };

export interface SessionValidationOptions {
  /** Current time in epoch milliseconds. Passed in so validation stays pure. */
  readonly now: number;
  /** Tolerance for clock drift between issuer and validator. Defaults to 0. */
  readonly clockSkewMs?: number;
}

function assertValidOptions(now: number, clockSkewMs: number): void {
  if (!Number.isFinite(now)) {
    throw new RangeError(`now must be a finite number, received ${String(now)}`);
  }
  if (!Number.isFinite(clockSkewMs) || clockSkewMs < 0) {
    throw new RangeError(`clockSkewMs must be a non-negative finite number, received ${String(clockSkewMs)}`);
  }
}

function isWellFormed(session: Session): boolean {
  return (
    typeof session.id === 'string' &&
    session.id.trim() !== '' &&
    typeof session.userId === 'string' &&
    session.userId.trim() !== '' &&
    Number.isFinite(session.issuedAt) &&
    Number.isFinite(session.expiresAt) &&
    session.expiresAt > session.issuedAt
  );
}

/**
 * A session is expired once `now` reaches `expiresAt + clockSkewMs`.
 * Malformed timestamps (NaN, Infinity) are treated as expired so they can never pass.
 */
export function isSessionExpired(session: Session, now: number, clockSkewMs = 0): boolean {
  assertValidOptions(now, clockSkewMs);
  if (!Number.isFinite(session.expiresAt)) {
    return true;
  }
  return now >= session.expiresAt + clockSkewMs;
}

export function validateSession(
  session: Session | null | undefined,
  options: SessionValidationOptions,
): SessionValidationResult {
  const clockSkewMs = options.clockSkewMs ?? 0;
  assertValidOptions(options.now, clockSkewMs);

  if (session === null || session === undefined) {
    return { valid: false, reason: 'MISSING' };
  }
  if (!isWellFormed(session)) {
    return { valid: false, reason: 'MALFORMED' };
  }
  if (session.issuedAt > options.now + clockSkewMs) {
    return { valid: false, reason: 'NOT_YET_VALID' };
  }
  if (isSessionExpired(session, options.now, clockSkewMs)) {
    return { valid: false, reason: 'EXPIRED' };
  }
  return { valid: true, session, remainingMs: session.expiresAt + clockSkewMs - options.now };
}
