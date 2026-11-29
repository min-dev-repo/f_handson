import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Session } from './session.ts';
import { isSessionExpired, validateSession } from './session.ts';

const ISSUED_AT = Date.UTC(2026, 0, 1, 0, 0, 0);
const ONE_HOUR = 60 * 60 * 1000;

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'sess_123',
    userId: 'user_1',
    issuedAt: ISSUED_AT,
    expiresAt: ISSUED_AT + ONE_HOUR,
    ...overrides,
  };
}

describe('isSessionExpired', () => {
  const session = makeSession();

  it('returns false before expiresAt', () => {
    assert.equal(isSessionExpired(session, session.expiresAt - 1), false);
  });

  it('returns true exactly at expiresAt (expiry is exclusive)', () => {
    assert.equal(isSessionExpired(session, session.expiresAt), true);
  });

  it('returns true after expiresAt', () => {
    assert.equal(isSessionExpired(session, session.expiresAt + 1), true);
  });

  it('extends the deadline by clockSkewMs', () => {
    assert.equal(isSessionExpired(session, session.expiresAt + 999, 1000), false);
    assert.equal(isSessionExpired(session, session.expiresAt + 1000, 1000), true);
  });

  it('treats non-finite expiresAt as expired', () => {
    assert.equal(isSessionExpired(makeSession({ expiresAt: Number.NaN }), ISSUED_AT), true);
    assert.equal(isSessionExpired(makeSession({ expiresAt: Number.POSITIVE_INFINITY }), ISSUED_AT), true);
  });

  it('throws on invalid now or clockSkewMs', () => {
    assert.throws(() => isSessionExpired(session, Number.NaN), RangeError);
    assert.throws(() => isSessionExpired(session, ISSUED_AT, -1), RangeError);
    assert.throws(() => isSessionExpired(session, ISSUED_AT, Number.POSITIVE_INFINITY), RangeError);
  });
});

describe('validateSession', () => {
  it('accepts an active session and reports remaining time', () => {
    const session = makeSession();
    const result = validateSession(session, { now: ISSUED_AT + 15 * 60 * 1000 });
    assert.deepEqual(result, { valid: true, session, remainingMs: 45 * 60 * 1000 });
  });

  it('accepts a session at the exact moment it was issued', () => {
    const result = validateSession(makeSession(), { now: ISSUED_AT });
    assert.equal(result.valid, true);
  });

  it('rejects a session at expiresAt', () => {
    const session = makeSession();
    assert.deepEqual(validateSession(session, { now: session.expiresAt }), { valid: false, reason: 'EXPIRED' });
  });

  it('rejects a session after expiresAt', () => {
    const session = makeSession();
    assert.deepEqual(validateSession(session, { now: session.expiresAt + ONE_HOUR }), {
      valid: false,
      reason: 'EXPIRED',
    });
  });

  it('applies clock skew to expiry and remaining time', () => {
    const session = makeSession();
    const result = validateSession(session, { now: session.expiresAt + 500, clockSkewMs: 1000 });
    assert.deepEqual(result, { valid: true, session, remainingMs: 500 });
  });

  it('rejects missing sessions', () => {
    assert.deepEqual(validateSession(null, { now: ISSUED_AT }), { valid: false, reason: 'MISSING' });
    assert.deepEqual(validateSession(undefined, { now: ISSUED_AT }), { valid: false, reason: 'MISSING' });
  });

  it('rejects sessions issued in the future beyond clock skew', () => {
    const session = makeSession();
    assert.deepEqual(validateSession(session, { now: ISSUED_AT - 1 }), { valid: false, reason: 'NOT_YET_VALID' });
    assert.equal(validateSession(session, { now: ISSUED_AT - 1, clockSkewMs: 1 }).valid, true);
  });

  const malformed: readonly [string, Partial<Session>][] = [
    ['empty id', { id: '' }],
    ['blank userId', { userId: '   ' }],
    ['NaN issuedAt', { issuedAt: Number.NaN }],
    ['infinite expiresAt', { expiresAt: Number.POSITIVE_INFINITY }],
    ['expiresAt equal to issuedAt', { expiresAt: ISSUED_AT }],
    ['expiresAt before issuedAt', { expiresAt: ISSUED_AT - 1 }],
  ];
  for (const [label, overrides] of malformed) {
    it(`rejects malformed session: ${label}`, () => {
      assert.deepEqual(validateSession(makeSession(overrides), { now: ISSUED_AT }), {
        valid: false,
        reason: 'MALFORMED',
      });
    });
  }

  // Session records often come from deserialized storage, so runtime shapes can violate the static type.
  const untypedRecords: readonly [string, Record<string, unknown>][] = [
    ['missing id', { userId: 'user_1', issuedAt: ISSUED_AT, expiresAt: ISSUED_AT + ONE_HOUR }],
    ['numeric id', { id: 1, userId: 'user_1', issuedAt: ISSUED_AT, expiresAt: ISSUED_AT + ONE_HOUR }],
    ['missing userId', { id: 'sess_123', issuedAt: ISSUED_AT, expiresAt: ISSUED_AT + ONE_HOUR }],
    ['null userId', { id: 'sess_123', userId: null, issuedAt: ISSUED_AT, expiresAt: ISSUED_AT + ONE_HOUR }],
    ['string timestamps', { id: 'sess_123', userId: 'user_1', issuedAt: '0', expiresAt: '9999999999999' }],
  ];
  for (const [label, record] of untypedRecords) {
    it(`rejects deserialized record without throwing: ${label}`, () => {
      const session = record as unknown as Session;
      assert.deepEqual(validateSession(session, { now: ISSUED_AT }), { valid: false, reason: 'MALFORMED' });
    });
  }

  it('throws on invalid options', () => {
    assert.throws(() => validateSession(makeSession(), { now: Number.NaN }), RangeError);
    assert.throws(() => validateSession(makeSession(), { now: ISSUED_AT, clockSkewMs: -5 }), RangeError);
  });

  it('does not mutate the input session', () => {
    const session = Object.freeze(makeSession());
    assert.doesNotThrow(() => validateSession(session, { now: ISSUED_AT }));
  });
});
