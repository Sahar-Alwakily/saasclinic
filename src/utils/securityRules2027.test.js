import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const rules = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8')).rules;
const cid = rules.clinics.$cid;

describe('security rules 2027-01-01', () => {
  it('قائمة كل المحلات للسوبر أدمن بس', () => {
    expect(rules.meta.clinics['.read']).toContain('superAdmins');
    expect(rules.meta.clinics['.read']).not.toContain('meta/users');
    expect(rules.meta.clinics.$cid['.read']).toContain("child('role').val() === 'admin'");
  });

  it('messaging بدون منح قراءة على الأب حتى ما تنزل للتوكنات', () => {
    expect(cid.messaging['.read']).toBeUndefined();
    expect(cid.messaging.meta.accessToken['.read']).toBe(false);
    expect(cid.messaging.meta.appSecret['.read']).toBe(false);
    expect(cid.messaging.twilio.authToken['.read']).toBe(false);
    expect(cid.messaging.onboarding['.read']).toContain('clinicId');
  });

  it('كتابة الخدمات والإعدادات والزباين للأدمن، وعلاجات الزبون للعامل', () => {
    ['services', 'scheduleSettings', 'appointmentSettings', 'customers'].forEach((k) => {
      expect(cid[k]['.write']).toContain("child('role').val() === 'admin'");
    });
    expect(cid.customers.$customerId.treatments['.write']).not.toContain("child('role')");
    expect(cid.appointments.$aid['.write']).not.toContain("child('role')");
  });

  it('حجز الزبون ما بيزرع سعر/خصم/تأكيد/دفع', () => {
    const v = cid.appointments.$aid['.validate'];
    expect(v).toContain("newData.child('status').val() === 'pending'");
    expect(v).toContain("!newData.child('price').exists()");
    expect(v).toContain("!newData.child('discountAmount').exists()");
    expect(v).toContain("!newData.child('paymentStatus').exists()");
  });

  it('فرع providers موجود: عرض عام وحجز زبون بدون زرع سعر', () => {
    const pid = rules.providers.$pid;
    expect(pid.info['.read']).toBe(true);
    expect(pid.services['.read']).toBe(true);
    expect(pid.appointments['.read']).toBe(false);
    expect(pid.appointments.$aid['.validate']).toContain("!newData.child('price').exists()");
    expect(pid.manageTokens['.read']).toBe(false);
    expect(pid.$other['.read']).toBe(false);
  });

  it('الباقة وإيميل المالك بعقد خاصة مو بـinfo العام', () => {
    expect(cid.private['.read']).toContain('clinicId');
    expect(cid.ownerPrivate['.read']).toContain("child('role').val() === 'admin'");
    expect(cid.info['.validate']).toContain("newData.child('ownerEmail')");
  });
});
