import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addDaysYmd, buildAppointment, isValidAppointment, normalizeTime, toYmd,
} from './appointmentContract';

const rules = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'));

describe('appointment contract', () => {
  it('maps Waraf mobile payload onto the dashboard field names', () => {
    const apt = buildAppointment({
      date: '2026-11-25',
      time: '15:00',
      patientName: 'سارة',
      patientPhone: '0501234567',
      patientUid: 'uid-1',
      customerId: 'c-1',
      service: 'حجز ورف',
      source: 'glow',
    });
    expect(apt.customerName).toBe('سارة');
    expect(apt.phoneNumber).toBe('0501234567');
    expect(apt.date).toBe('2026-11-25');
    expect(apt.time).toBe('15:00');
    expect(apt.status).toBe('pending');
    expect(isValidAppointment(apt)).toBe(true);
  });

  it('normalizes Arabic and 24h time labels', () => {
    expect(normalizeTime('03:00 م')).toBe('15:00');
    expect(normalizeTime('12:00 ص')).toBe('00:00');
    expect(normalizeTime('09:30')).toBe('09:30');
    expect(normalizeTime('nonsense')).toBe('');
  });

  it('rejects the old hard-coded date format and missing identity fields', () => {
    expect(isValidAppointment({ customerName: 'سارة', phoneNumber: '050', date: '05/13/2025', time: '11:30', status: 'pending' })).toBe(false);
    expect(isValidAppointment({ customerName: '', phoneNumber: '050', date: '2026-11-25', time: '11:30', status: 'pending' })).toBe(false);
  });

  it('builds real YYYY-MM-DD days instead of a fixed May 2025', () => {
    expect(toYmd(new Date(2026, 10, 25))).toBe('2026-11-25');
    expect(addDaysYmd('2026-11-25', 1)).toBe('2026-11-26');
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('database rules match the contract', () => {
  const cid = rules.rules.clinics.$cid;
  const apt = cid.appointments.$aid;

  it('does not grant a blanket public read on clinics', () => {
    expect(rules.rules.clinics['.read']).toBeUndefined();
    expect(cid.info['.read']).toBe(true);
    expect(cid.appointments['.read']).toContain('auth != null');
    expect(cid.appointments['.read']).toContain("child('clinicId')");
    expect(cid.manageTokens['.read']).toContain('auth != null');
    expect(cid.slotLocks['.write']).toContain('auth != null');
    expect(cid.waReminderTemplates['.write']).toBe(false);
  });

  it('validates canonical appointment fields, not the obsolete name/phone pair', () => {
    const validate = apt['.validate'];
    expect(validate).toContain("'customerName'");
    expect(validate).toContain("'phoneNumber'");
    expect(validate).toContain("'status'");
    expect(validate).not.toContain("'name'");
    expect(validate).toContain('matches');
  });

  it('no longer lets any signed-in user overwrite an appointment or review', () => {
    expect(apt['.write']).not.toContain('auth != null ||');
    expect(cid.reviews.$rid['.write']).not.toContain('auth != null ||');
    expect(cid.orders['.write']).not.toContain('auth != null ||');
  });

  it('keeps identity roles and superadmin membership out of client writes', () => {
    expect(rules.rules.meta.users.$uid['.write']).not.toContain('auth.uid === $uid');
    expect(rules.rules.meta.superAdmins.$uid['.write']).not.toContain('!root.child');
    expect(rules.rules.meta.superAdmins.$uid['.write']).toContain("root.child('meta/superAdmins')");
  });
});
