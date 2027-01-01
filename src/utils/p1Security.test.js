import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasCap, withinBranchLimit, withinUserLimit } from '../config/plans';

const rules = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'));

describe('P1 rules hardening', () => {
  const cid = rules.rules.clinics.$cid;
  const platform = rules.rules.platform;

  it('keeps plan and trial fields out of client writes', () => {
    expect(cid.info.plan['.write']).toBe(false);
    expect(cid.info.trialStartedAt['.write']).toBe(false);
    expect(cid.info.trialEndsAt['.write']).toBe(false);
    expect(cid.info.subscriptionStatus['.write']).toBe(false);
  });

  it('requires admin/support role for admin-only clinic nodes', () => {
    ['products', 'blog', 'branches', 'users', 'marketingSettings', 'supportRequests'].forEach((key) => {
      expect(cid[key]['.write']).toContain("child('role').val() === 'admin'");
    });
    expect(cid.services['.write']).toContain("child('role').val() === 'admin'");
    expect(cid.appointments.$aid['.write']).not.toContain("child('role')");
  });

  it('moves support session and group-offer writes to callables', () => {
    expect(platform.supportSessions.$token['.write']).toBe(false);
    expect(platform.rateLimits['.write']).toBe(false);
    expect(cid.groupOffers.$oid.accepts['.write']).toBe(false);
  });

  it('allows clinic members to read the group-offers list, not only one offer', () => {
    // بدون قراءة على مستوى القائمة، إنشاء العرض بينجح بس القائمة والعدد بيضلوا صفر
    expect(cid.groupOffers['.read']).toContain("child('role').val() === 'admin'");
    // registrants (names/phones) are owner/staff/super-admin only; public sees the count
    expect(cid.groupOffers.$oid['.read']).toBeUndefined();
    expect(cid.groupOffers.$oid.accepts['.read']).toContain("child('role').val() === 'admin'");
    expect(cid.groupOffers.$oid.acceptsCount['.read']).toBe(true);
    expect(cid.groupOffers.$oid.acceptsCount['.write']).toBe(false);
  });

  it('binds platform requests to the authenticated clinic member', () => {
    expect(platform.requests.$rid['.write']).toContain("newData.child('requesterUid').val() === auth.uid");
    expect(platform.productOrders.$oid['.write']).toContain("newData.child('clinicId').val()");
  });

  it('keeps Meta secrets out of client-readable messaging fields', () => {
    expect(cid.messaging.meta.accessToken['.read']).toBe(false);
    expect(cid.messaging.meta.appSecret['.read']).toBe(false);
    expect(cid.messaging.twilio.authToken['.write']).toBe(false);
  });
});

describe('trial expiry enforcement', () => {
  const trial = { plan: 'trial', trialEndsAt: Date.now() - 1000 };
  const config = { trial: { caps: { marketing: true }, maxUsers: 5, maxBranches: 2 } };

  it('disables caps and limits after expiry', () => {
    expect(hasCap(trial, 'marketing', config)).toBe(false);
    expect(withinUserLimit(trial, 1, config)).toBe(false);
    expect(withinBranchLimit(trial, 1, config)).toBe(false);
  });

  it('keeps paid plans unaffected', () => {
    const paid = { plan: 'pro', trialEndsAt: Date.now() - 1000 };
    expect(hasCap(paid, 'marketing', { pro: { caps: { marketing: true } } })).toBe(true);
  });
});
