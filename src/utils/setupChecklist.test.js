import { describe, expect, it } from 'vitest';
import { arNumber, deriveSetupSteps, isWhatsAppOnline } from './setupChecklist';

const owner = { id: 'o1', role: 'admin', isSpecialist: true };
const fresh = {
  branches: [{ id: 'b1', name: 'الفرع الرئيسي', address: '', isDefault: true }],
  schedules: { b1_o1: { day_0: { active: true, start: 9, end: 17 }, holidays: '' } },
  owner,
  services: [],
  whatsappOnline: false,
  info: {},
};

describe('deriveSetupSteps', () => {
  it('عيادة جديدة: الدوام خالص من الافتراضي والفرع هو الخطوة الجاية', () => {
    const state = deriveSetupSteps(fresh);
    expect(state.total).toBe(6);
    expect(state.doneCount).toBe(1);
    expect(state.nextStepId).toBe('branch');
    expect(state.steps.find((s) => s.id === 'branch').to).toBe('/branches?edit=b1');
    expect(state.steps.find((s) => s.id === 'schedule').done).toBe(true);
    expect(state.allDone).toBe(false);
  });

  it('الفرع بيخلص بس ينكتب عنوانه، والخدمة بس تنضاف', () => {
    const state = deriveSetupSteps({
      ...fresh,
      branches: [{ id: 'b1', address: 'رهط، متحام 3' }],
      services: [{ id: 's1', title: 'ليزر' }],
    });
    expect(state.steps.find((s) => s.id === 'branch').done).toBe(true);
    expect(state.steps.find((s) => s.id === 'service').done).toBe(true);
    expect(state.nextStepId).toBe('location');
  });

  it('بدون فرع أصلاً الزر بيودي لصفحة الفروع', () => {
    const state = deriveSetupSteps({ ...fresh, branches: [], schedules: {} });
    expect(state.steps[0].to).toBe('/branches');
    expect(state.steps.find((s) => s.id === 'schedule').done).toBe(false);
  });

  it('واتساب بيخلص بالربط أو بـ«بعدين»، والمشاركة بتنحفظ', () => {
    const skipped = deriveSetupSteps({
      ...fresh,
      info: { setupChecklist: { whatsappSkippedAt: 123 } },
    });
    expect(skipped.steps.find((s) => s.id === 'whatsapp').done).toBe(true);

    const done = deriveSetupSteps({
      branches: [{ id: 'b1', address: 'رهط', location: { lat: 31.39, lng: 34.75, address: 'رهط' } }],
      schedules: fresh.schedules,
      owner,
      services: [{ id: 's1' }],
      whatsappOnline: true,
      info: { setupChecklist: { sharedAt: 456 } },
    });
    expect(done.allDone).toBe(true);
    expect(done.nextStepId).toBeNull();
  });

  it('إذا أطفت «أنا بعمل الجلسات» خطوة الدوام ما بتعلّقها', () => {
    const state = deriveSetupSteps({
      ...fresh,
      schedules: {},
      owner: { ...owner, isSpecialist: false },
    });
    expect(state.steps.find((s) => s.id === 'schedule').done).toBe(true);
  });

  it('الإخفاء بينقرأ من البيانات المحفوظة', () => {
    const state = deriveSetupSteps({ ...fresh, info: { setupChecklist: { dismissedAt: 1 } } });
    expect(state.dismissed).toBe(true);
  });
});

describe('isWhatsAppOnline', () => {
  it('بيطابق حالة لوحة الربط الحقيقية', () => {
    expect(isWhatsAppOnline({ senderStatus: 'ONLINE' })).toBe(true);
    expect(isWhatsAppOnline({ status: 'online' })).toBe(true);
    expect(isWhatsAppOnline({ senderStatus: 'OTP_REQUIRED' })).toBe(false);
    expect(isWhatsAppOnline(null)).toBe(false);
  });
});

describe('arNumber', () => {
  it('أرقام عربية للتقدم', () => {
    expect(arNumber(2)).toBe('٢');
    expect(arNumber(5)).toBe('٥');
  });
});

describe('خطوة الموقع على الخريطة', () => {
  it('بتخلص بس ينحفظ موقع الفرع، والزر بيودي لتعديل الفرع', () => {
    const state = deriveSetupSteps({
      ...fresh,
      branches: [{ id: 'b1', address: 'رهط', location: { lat: 31.39, lng: 34.75 } }],
    });
    const step = state.steps.find((s) => s.id === 'location');
    expect(step.done).toBe(true);
    expect(step.label).toBe('حدد موقع محلك على الخريطة');
    expect(step.to).toBe('/branches?edit=b1');
  });

  it('اختيارية: «بعدين» بيخلصها، وإحداثيات غلط ما بتخلصها', () => {
    const skipped = deriveSetupSteps({ ...fresh, info: { setupChecklist: { locationSkippedAt: 1 } } });
    expect(skipped.steps.find((s) => s.id === 'location').done).toBe(true);
    const bad = deriveSetupSteps({ ...fresh, branches: [{ id: 'b1', location: { lat: 999, lng: 0 } }] });
    expect(bad.steps.find((s) => s.id === 'location').done).toBe(false);
  });
});
