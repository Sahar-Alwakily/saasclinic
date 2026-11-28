import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canUseWaMeFallback } from './waFallback';

const rules = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'));

describe('P2 audit and approval rules', () => {
  const platform = rules.rules.platform;
  const cid = rules.rules.clinics.$cid;

  it('makes platform audit trails server-only', () => {
    expect(platform.activity['.write']).toBe(false);
    expect(platform.auditLog['.write']).toBe(false);
    expect(platform.activity.$aid).toBeUndefined();
    expect(platform.auditLog.$aid).toBeUndefined();
  });

  it('keeps offer approval fields out of client writes', () => {
    const offer = cid.winbackOffers.$oid;
    expect(offer['.validate']).toContain("newData.child('adminApproved').val() === data.child('adminApproved').val()");
    expect(offer['.validate']).toContain("newData.child('approvedByUid').val() === data.child('approvedByUid').val()");
  });

  it('keeps protected plan and secret fields unchanged through ancestor validation', () => {
    expect(cid.info['.validate']).toContain("newData.child('plan').val() === data.child('plan').val()");
    expect(cid.info['.validate']).toContain("newData.child('trialEndsAt').val() === data.child('trialEndsAt').val()");
    expect(cid.messaging['.validate']).toContain("!newData.child('meta').child('accessToken').exists() || newData.child('meta').child('accessToken').val() === data.child('meta').child('accessToken').val()");
    expect(cid.messaging['.validate']).toContain("newData.child('meta').child('verifyToken').val() === data.child('meta').child('verifyToken').val()");
    expect(cid.messaging['.validate']).toContain("!newData.child('twilio').child('authToken').exists() || newData.child('twilio').child('authToken').val() === data.child('twilio').child('authToken').val()");
    expect(cid.groupOffers.$oid['.validate']).toContain("newData.child('accepts').val() === data.child('accepts').val()");
  });
});

describe('wa.me fallback policy', () => {
  it('allows only explicit provider-unavailable states', () => {
    expect(canUseWaMeFallback({ ok: false, skipped: 'sender_not_online' })).toBe(true);
    expect(canUseWaMeFallback({ ok: false, skipped: 'provider_unavailable' })).toBe(true);
  });

  it('blocks policy, approval, duplicate, and error fallbacks', () => {
    ['opt_out', 'template_not_approved', 'duplicate', 'not_e164', 'in_flight'].forEach((skipped) => {
      expect(canUseWaMeFallback({ ok: false, skipped })).toBe(false);
    });
    expect(canUseWaMeFallback({ ok: false, error: 'network down' })).toBe(false);
    expect(canUseWaMeFallback({ ok: true })).toBe(false);
  });
});
