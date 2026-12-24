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

  it('واتساب لا يكتمل بـ«بعدين»: مؤجل وغير محسوب، والمشاركة بتنحفظ', () => {
    const skipped = deriveSetupSteps({
      ...fresh,
      info: { setupChecklist: { whatsappSkippedAt: 123 } },
    });
    const wa = skipped.steps.find((s) => s.id === 'whatsapp');
    expect(wa.done).toBe(false);
    expect(wa.skipped).toBe(true);
    expect(wa.status).toBe('skipped');
    expect(skipped.skippedCount).toBe(1);
    expect(skipped.doneCount).toBe(1); // الدوام فقط، والتأجيل لا يزيد التقدم
    expect(skipped.allDone).toBe(false);
    expect(skipped.nextStepId).toBe('branch'); // التأجيل لا يحجب الخطوة التالية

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

  it('اختيارية: «بعدين» يؤجلها دون إنجازها، وإحداثيات غلط ما بتخلصها', () => {
    const skipped = deriveSetupSteps({ ...fresh, info: { setupChecklist: { locationSkippedAt: 1 } } });
    const loc = skipped.steps.find((s) => s.id === 'location');
    expect(loc.done).toBe(false);
    expect(loc.skipped).toBe(true);
    expect(skipped.doneCount).toBe(1);
    const bad = deriveSetupSteps({ ...fresh, branches: [{ id: 'b1', location: { lat: 999, lng: 0 } }] });
    expect(bad.steps.find((s) => s.id === 'location').done).toBe(false);
  });

  it('كل الخطوات منجزة عدا واتساب مؤجل: المحل غير جاهز والعدد متسق', () => {
    const state = deriveSetupSteps({
      branches: [{ id: 'b1', address: 'رهط', location: { lat: 31.39, lng: 34.75 } }],
      schedules: fresh.schedules,
      owner,
      services: [{ id: 's1' }],
      whatsappOnline: false,
      info: { setupChecklist: { sharedAt: 456, whatsappSkippedAt: 123 } },
    });
    expect(state.doneCount).toBe(5);
    expect(state.total).toBe(6);
    expect(state.skippedCount).toBe(1);
    expect(state.remainingCount).toBe(1);
    expect(state.allDone).toBe(false);
    expect(state.nextStepId).toBeNull();
  });

  it('الربط بعد التأجيل ينجز الخطوة ويلغي وصفها بالمؤجلة', () => {
    const state = deriveSetupSteps({
      ...fresh,
      whatsappOnline: true,
      info: { setupChecklist: { whatsappSkippedAt: 123 } },
    });
    const wa = state.steps.find((s) => s.id === 'whatsapp');
    expect(wa.done).toBe(true);
    expect(wa.skipped).toBe(false);
    expect(state.skippedCount).toBe(0);
  });
});
