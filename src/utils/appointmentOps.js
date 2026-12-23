import { ref, runTransaction } from 'firebase/database';
import { normalizePhone, waDigits } from './winback';
import { slotsForBooking, isFutureSlot, toYmd } from './scheduleSlots';
import { parseTimeOffset } from './timeParse';
import { BOOKABLE_STATUSES, GONE_STATUSES } from './statuses';

/** Appointment start using the stored time ("10:00 ص" / "3:30 م") instead of a midday guess. */
function appointmentStart(apt) {
  if (!apt?.date) return null;
  const start = new Date(`${apt.date}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const offset = parseTimeOffset(apt.time);
  if (offset == null) {
    start.setHours(12, 0, 0, 0);
    return start;
  }
  const hours = Math.floor(offset);
  const minutes = Math.min(59, Math.max(0, Math.round((offset - hours) * 60)));
  start.setHours(hours, minutes, 0, 0);
  return start;
}

export const DEFAULT_APT_SETTINGS = {
  autoConfirm: true,
  timezone: 'Asia/Jerusalem',
  reminderHours: [24, 3],
  reminderCap: 3,
  extraConfirmEnabled: true,
  highValueAmount: 250,
  depositPolicyEnabled: false,
  depositNote: 'العربون يُطبَّق يدوياً وفق قوانين العيادة، دون خصم آلي.',
  cancellationPolicy: 'يمكن إلغاء أو تغيير الموعد قبل 24 ساعة عبر رابط التأكيد. التأخير أكثر من 15 دقيقة قد يتطلب إعادة جدولة حسب توفر العيادة.',
  waitlistOfferMinutes: 30,
  messageCost: 0.4,
  aiCostMonthly: 0,
  holidays: '',
  quietStart: 10,
  quietEnd: 18,
  noshowFollowupHours: 4,
};

export function mergeAptSettings(raw) {
  return { ...DEFAULT_APT_SETTINGS, ...(raw || {}), reminderHours: raw?.reminderHours || DEFAULT_APT_SETTINGS.reminderHours };
}

export function slotKey(branchId, specialistId, date, time) {
  const safe = String(time || '').replace(/[.#$[\]/]/g, '_');
  return `${branchId || 'x'}__${specialistId || 'any'}__${date || ''}__${safe}`;
}

export function makeToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function appendHistory(apt, entry) {
  const history = Array.isArray(apt?.history) ? apt.history : [];
  return [...history, { at: Date.now(), ...entry }].slice(-40);
}

export function isHoliday(dateStr, settings, schedules) {
  const list = String(settings?.holidays || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  const clinic = String(schedules?._clinicHolidays?.holidays || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  return list.includes(dateStr) || clinic.includes(dateStr);
}

export function occupiedKeys(appointments) {
  const set = new Set();
  (appointments || []).forEach((a) => {
    if (GONE_STATUSES.includes(a.status)) return;
    set.add(slotKey(a.branchId, a.specialistId, a.date, a.time));
  });
  return set;
}

/** موعد ثاني شاغل نفس الوقت بالضبط، أو null. الملغي/الغايب ما بيحجز، وexcludeId هو الموعد نفسه وقت النقل. */
export function findSlotConflict(appointments, candidate, excludeId) {
  if (!candidate?.date || !candidate?.time) return null;
  const key = slotKey(candidate.branchId, candidate.specialistId, candidate.date, candidate.time);
  return (appointments || []).find((a) => a.id !== excludeId
    && !GONE_STATUSES.includes(a.status)
    && slotKey(a.branchId, a.specialistId, a.date, a.time) === key) || null;
}

/** مواعيد زبونة: بـcustomerId أو بنفس رقم التلفون، شو ما كان اسم حقل الرقم بالموعد. */
export function customerAppointments(appointments, customer) {
  if (!customer) return [];
  const phone = normalizePhone(customer.phone);
  return (appointments || []).filter((a) => (customer.id && a.customerId === customer.id)
    || (phone && normalizePhone(a.phoneNumber || a.patientPhone || a.phone) === phone));
}

/**
 * شو نكتب بعد محاولة تذكير، حسب شو صار فعلاً:
 * twilio = انبعت (السيرفر بيختم remindersSent، ما منكتب عالموعد من هون، بس سجل).
 * wa.me = انفتح واتساب يدوي وناطر تأكيد، مو مبعوت ومو محسوب.
 * غير هيك = ما انبعت، وما منكتب شي.
 */
export function reminderOutcome(result, apt, hoursKey, now = Date.now()) {
  const skipped = result?.skipped;
  if (skipped === 'opt_out') return { kind: 'opt_out', toast: 'info', message: 'الزبونة وقفت الرسائل', aptPatch: null, audit: false };
  if (skipped === 'duplicate') return { kind: 'duplicate', toast: 'info', message: 'أُرسل هذا التذكير مسبقاً', aptPatch: null, audit: false };
  if (skipped === 'template_not_approved') return { kind: 'template_not_approved', toast: 'info', message: 'الرسالة ناطرة موافقة واتساب، ما بتنبعت هسا', aptPatch: null, audit: false };
  if (result?.channel === 'twilio') {
    return { kind: 'sent', toast: 'success', message: 'انبعتت الرسالة واتساب', aptPatch: null, audit: true };
  }
  if (result?.channel === 'wa.me') {
    return {
      kind: 'awaiting_manual',
      toast: 'info',
      message: 'انفتح واتساب يدوي — لسا ما تسجّل التذكير مبعوت',
      aptPatch: {
        reminderManual: {
          ...(apt?.reminderManual || {}),
          [String(hoursKey)]: { status: 'awaiting_manual', manualOpenedAt: now },
        },
        history: appendHistory(apt, { action: 'reminder_manual_opened', hours: hoursKey, status: 'awaiting_manual' }),
      },
      audit: true,
    };
  }
  if (result?.channel === 'blocked') {
    return { kind: 'blocked', toast: 'info', message: 'ما انبعت التذكير — شوفي موافقة الزبونة أو القالب', aptPatch: null, audit: false };
  }
  return { kind: 'failed', toast: 'error', message: 'ما انبعت التذكير، جربي كمان', aptPatch: null, audit: false };
}

/** فتح واتساب لمتابعة الغياب: ناطر تأكيد، مو مبعوت ومو محسوب. */
export function noshowManualPatch(now = Date.now()) {
  return { noshowFollowupStatus: 'awaiting_manual', noshowManualOpenedAt: now };
}

/** تأكيد الموظفة إنها بعتت متابعة الغياب فعلاً: هسا بس بتنحسب مبعوتة. */
export function noshowConfirmPatch(apt, now = Date.now()) {
  return {
    noshowFollowupSent: true,
    noshowFollowupStatus: 'sent',
    noshowFollowupSentAt: now,
    messageCount: (apt?.messageCount || 0) + 1,
  };
}

export async function claimSlot(database, clinicId, key, appointmentId) {
  const result = await runTransaction(ref(database, `clinics/${clinicId}/slotLocks/${key}`), (cur) => {
    if (cur && cur.appointmentId && cur.appointmentId !== appointmentId) return;
    return { appointmentId, at: Date.now() };
  });
  return result.committed && result.snapshot.val()?.appointmentId === appointmentId;
}

export async function releaseSlot(database, clinicId, key, appointmentId) {
  await runTransaction(ref(database, `clinics/${clinicId}/slotLocks/${key}`), (cur) => {
    if (!cur) return null;
    if (cur.appointmentId && cur.appointmentId !== appointmentId) return cur;
    return null;
  });
}

export function needsExtraConfirm(price, settings) {
  return !!(settings.extraConfirmEnabled && Number(price || 0) >= Number(settings.highValueAmount || 0));
}

export function phoneHistory(appointments, phone) {
  const key = normalizePhone(phone);
  const list = (appointments || []).filter((a) => normalizePhone(a.phoneNumber) === key);
  const done = list.filter((a) => ['attended', 'noshow', 'cancelled', 'confirmed'].includes(a.status));
  const noshow = list.filter((a) => a.status === 'noshow').length;
  const cancelled = list.filter((a) => a.status === 'cancelled').length;
  const attended = list.filter((a) => a.status === 'attended').length;
  const n = Math.max(noshow + cancelled + attended, done.length);
  return { list, n, noshow, cancelled, attended };
}

export function noShowRisk(appointments, apt, now = new Date()) {
  const hist = phoneHistory(appointments, apt.phoneNumber);
  if (hist.n < 5) {
    return { score: null, confidence: 'غير كافية', label: 'بيانات قليلة — لا استنتاج آلي', earlyConfirm: false };
  }
  const rate = hist.noshow / hist.n;
  const cancelRate = hist.cancelled / hist.n;
  let score = Math.round((rate * 70 + cancelRate * 25) * 100) / 100;
  if (apt.status === 'pending') score += 8;
  score = Math.min(95, Math.round(score));
  const confidence = hist.n >= 12 ? 'مرتفعة' : hist.n >= 8 ? 'متوسطة' : 'منخفضة';
  const earlyConfirm = score >= 35 && BOOKABLE_STATUSES.includes(apt.status);
  const start = appointmentStart(apt);
  const hoursBefore = start ? (start - now) / 3600000 : NaN;
  const extraAt = hoursBefore > 6 ? 6 : Math.max(2, Math.round(hoursBefore / 2));
  return { score, confidence, label: `احتمال عدم حضور تقريبي ${score}%`, earlyConfirm, extraReminderHours: extraAt, n: hist.n };
}

export function waitlistScore(entry, slot, now = Date.now()) {
  let score = 0;
  if (entry.serviceId && slot.serviceId && entry.serviceId === slot.serviceId) score += 40;
  else if (entry.service && slot.service && entry.service === slot.service) score += 30;
  if (entry.branchId && slot.branchId && entry.branchId === slot.branchId) score += 25;
  if (entry.specialistId && slot.specialistId && entry.specialistId === slot.specialistId) score += 20;
  const hour = parseInt(String(slot.time || '').replace(/\D/g, '').slice(0, 2) || '12', 10);
  if (entry.preferredTimes === 'any') score += 5;
  if (entry.preferredTimes === 'morning' && hour < 12) score += 10;
  if (entry.preferredTimes === 'afternoon' && hour >= 12) score += 10;
  const ageHours = (now - (entry.createdAt || now)) / 3600000;
  score += Math.min(15, ageHours / 24);
  return score;
}

export function rankWaitlist(entries, slot) {
  return (entries || [])
    .filter((e) => e.status === 'waiting' || e.status === 'offered')
    .filter((e) => !e.serviceId || !slot.serviceId || e.serviceId === slot.serviceId || e.service === slot.service)
    .map((e) => ({ ...e, fit: waitlistScore(e, slot) }))
    .sort((a, b) => b.fit - a.fit || (a.createdAt || 0) - (b.createdAt || 0));
}

export function upcomingGaps({ schedules, appointments, branches, dateStr, now = new Date() }) {
  const taken = occupiedKeys(appointments);
  const gaps = [];
  if (!dateStr || dateStr < toYmd(now)) return gaps;
  Object.keys(schedules || {}).forEach((key) => {
    const idx = key.indexOf('_');
    if (idx < 0 || key.startsWith('_')) return;
    const branchId = key.slice(0, idx);
    const specialistId = key.slice(idx + 1);
    const info = slotsForBooking(schedules, branchId, specialistId, dateStr);
    (info.slots || []).forEach((time) => {
      if (taken.has(slotKey(branchId, specialistId, dateStr, time))) return;
      if (!isFutureSlot(dateStr, time, now)) return;
      gaps.push({ date: dateStr, time, branchId, specialistId, branchName: (branches || []).find((b) => b.id === branchId)?.name || '' });
    });
  });
  return gaps;
}

export function reminderDue(apt, settings, now = new Date()) {
  if (!BOOKABLE_STATUSES.includes(apt.status)) return [];
  const hours = (settings.reminderHours || [24, 3]).map(Number);
  const sent = apt.remindersSent || {};
  const start = appointmentStart(apt);
  if (!start) return [];
  const hoursLeft = (start - now) / 3600000;
  return hours.filter((h) => hoursLeft <= h && hoursLeft > 0 && !sent[String(h)]);
}

export function recoveredRevenue(appointments, settings) {
  const filled = (appointments || []).filter((a) => a.filledFromCancelledId);
  const uniqueCancel = new Set();
  const rows = [];
  filled.forEach((a) => {
    const cid = a.filledFromCancelledId;
    if (uniqueCancel.has(cid)) return;
    uniqueCancel.add(cid);
    const actual = ['attended', 'confirmed'].includes(a.status) ? Number(a.price || 0) : 0;
    const estimated = Number(a.price || 0);
    rows.push({ id: a.id, cancelledId: cid, actual, estimated, status: a.status });
  });
  const actual = rows.reduce((s, r) => s + r.actual, 0);
  const estimated = rows.reduce((s, r) => s + r.estimated, 0);
  const msgs = (appointments || []).reduce((s, a) => s + Number(a.messageCount || 0), 0);
  const cost = msgs * Number(settings.messageCost || 0) + Number(settings.aiCostMonthly || 0);
  return { rows, filledCount: rows.length, actual, estimated, cost, net: actual - cost };
}

export function statusRates(appointments) {
  const list = appointments || [];
  const n = list.length || 1;
  const count = (st) => list.filter((a) => a.status === st).length;
  return {
    total: list.length,
    attended: count('attended'),
    cancelled: count('cancelled'),
    noshow: count('noshow'),
    pending: count('pending'),
    confirmed: count('confirmed'),
    attendRate: Math.round((count('attended') / n) * 100),
    cancelRate: Math.round((count('cancelled') / n) * 100),
    noshowRate: Math.round((count('noshow') / n) * 100),
  };
}

export function manageUrl(clinicId, token) {
  if (typeof window === 'undefined') return `/book/${clinicId}/manage/${token}`;
  return `${window.location.origin}/book/${clinicId}/manage/${token}`;
}

export function reminderBody(clinicName, apt, clinicId, variant = 'A') {
  const link = apt.manageToken ? manageUrl(clinicId, apt.manageToken) : '';
  const a = variant === 'B'
    ? `تأكيد موعدكِ في ${clinicName}: ${apt.date} ${apt.time}.`
    : `تذكير بموعدكِ لدى ${clinicName} يوم ${apt.date} الساعة ${apt.time}.`;
  return `${a}\nللتأكيد أو الإلغاء أو التغيير: ${link}\nهذه رسالة تنظيمية فقط.`;
}

export function noshowFollowupBody(clinicName, apt, clinicId) {
  const link = apt.manageToken ? manageUrl(clinicId, apt.manageToken) : `${typeof window !== 'undefined' ? window.location.origin : ''}/book/${clinicId}`;
  return `مرحباً، نأمل أن تكوني بخير. فاتكِ موعد ${apt.service || 'الجلسة'} في ${clinicName}. إن رغبتِ بإعادة الحجز: ${link}`;
}

export { normalizePhone, waDigits };
