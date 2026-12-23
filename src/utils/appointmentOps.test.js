import { describe, expect, it } from 'vitest';
import {
  customerAppointments,
  findSlotConflict,
  noshowConfirmPatch,
  noshowManualPatch,
  reminderOutcome,
} from './appointmentOps';

const base = {
  id: 'a1', branchId: 'b1', specialistId: 's1', date: '2026-12-28', time: '10:00 ص', status: 'confirmed',
};

describe('findSlotConflict', () => {
  it('يلقى موعد ثاني بنفس الوقت', () => {
    expect(findSlotConflict([base], { branchId: 'b1', specialistId: 's1', date: '2026-12-28', time: '10:00 ص' }, 'a2')?.id).toBe('a1');
  });

  it('بيستثني الموعد نفسه وقت النقل', () => {
    expect(findSlotConflict([base], { branchId: 'b1', specialistId: 's1', date: '2026-12-28', time: '10:00 ص' }, 'a1')).toBeNull();
  });

  it('الملغي والغايب ما بيحجزوا الوقت', () => {
    const gone = [
      { ...base, id: 'c1', status: 'cancelled' },
      { ...base, id: 'n1', status: 'noshow' },
    ];
    expect(findSlotConflict(gone, { branchId: 'b1', specialistId: 's1', date: '2026-12-28', time: '10:00 ص' })).toBeNull();
  });

  it('وقت أو مختصة أو فرع ثاني مو تعارض', () => {
    expect(findSlotConflict([base], { branchId: 'b1', specialistId: 's1', date: '2026-12-28', time: '11:00 ص' })).toBeNull();
    expect(findSlotConflict([base], { branchId: 'b1', specialistId: 's2', date: '2026-12-28', time: '10:00 ص' })).toBeNull();
    expect(findSlotConflict([base], { branchId: 'b2', specialistId: 's1', date: '2026-12-28', time: '10:00 ص' })).toBeNull();
  });
});

describe('customerAppointments', () => {
  const customer = { id: 'cust1', phone: '050-123-4567' };
  const apts = [
    { id: 'by-id', customerId: 'cust1', phoneNumber: '0599999999' },
    { id: 'by-phoneNumber', phoneNumber: '+972501234567' },
    { id: 'by-patientPhone', patientPhone: '0501234567' },
    { id: 'by-phone', phone: '972501234567' },
    { id: 'other', phoneNumber: '0507654321' },
    { id: 'empty', phoneNumber: '' },
  ];

  it('بيطابق بـcustomerId أو بالرقم شو ما كان اسم الحقل وصيغته', () => {
    expect(customerAppointments(apts, customer).map((a) => a.id))
      .toEqual(['by-id', 'by-phoneNumber', 'by-patientPhone', 'by-phone']);
  });

  it('رقم فاضي ما بيطابق رقم فاضي', () => {
    expect(customerAppointments(apts, { id: '', phone: '' })).toEqual([]);
    expect(customerAppointments(apts, null)).toEqual([]);
  });
});

describe('reminderOutcome', () => {
  const apt = { id: 'a1', remindersSent: {}, messageCount: 2, history: [] };

  it('twilio: نجاح بدون كتابة عالموعد من العميل، بس سجل', () => {
    const out = reminderOutcome({ channel: 'twilio', ok: true }, apt, 24, 1000);
    expect(out.kind).toBe('sent');
    expect(out.toast).toBe('success');
    expect(out.aptPatch).toBeNull();
    expect(out.audit).toBe(true);
  });

  it('wa.me: ناطر تأكيد يدوي، مو مبعوت ومو محسوب', () => {
    const out = reminderOutcome({ channel: 'wa.me', skipped: 'provider_unavailable' }, apt, 24, 1000);
    expect(out.kind).toBe('awaiting_manual');
    expect(out.toast).toBe('info');
    expect(out.aptPatch.reminderManual['24']).toEqual({ status: 'awaiting_manual', manualOpenedAt: 1000 });
    expect(out.aptPatch).not.toHaveProperty('remindersSent');
    expect(out.aptPatch).not.toHaveProperty('messageCount');
  });

  it('محظور أو فشل أو وقف رسائل أو مكرر: ما منكتب شي', () => {
    for (const result of [
      { channel: 'blocked', skipped: 'quiet_hours' },
      { channel: 'none', error: 'boom' },
      { channel: 'none', error: 'popup_blocked', skipped: 'provider_unavailable' },
      { channel: 'blocked', skipped: 'opt_out' },
      { channel: 'blocked', skipped: 'duplicate' },
      { channel: 'blocked', skipped: 'template_not_approved' },
    ]) {
      const out = reminderOutcome(result, apt, 24, 1000);
      expect(out.aptPatch).toBeNull();
      expect(out.audit).toBe(false);
      expect(out.toast).not.toBe('success');
    }
  });
});

describe('متابعة الغياب', () => {
  it('فتح واتساب: ناطر تأكيد، مو مبعوت ومو محسوب', () => {
    const patch = noshowManualPatch(1000);
    expect(patch).toEqual({ noshowFollowupStatus: 'awaiting_manual', noshowManualOpenedAt: 1000 });
    expect(patch).not.toHaveProperty('noshowFollowupSent');
    expect(patch).not.toHaveProperty('messageCount');
  });

  it('التأكيد بس بيحسبها مبعوتة', () => {
    expect(noshowConfirmPatch({ messageCount: 2 }, 2000)).toEqual({
      noshowFollowupSent: true,
      noshowFollowupStatus: 'sent',
      noshowFollowupSentAt: 2000,
      messageCount: 3,
    });
  });
});
