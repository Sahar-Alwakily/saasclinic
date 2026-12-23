import { randomUUID } from 'node:crypto';
import { getDatabase } from 'firebase-admin/database';

const db = () => getDatabase();

export const BOOKABLE_STATUSES = ['pending', 'confirmed', 'rescheduled'];
export const GONE_STATUSES = ['cancelled', 'noshow'];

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
  return {
    ...DEFAULT_APT_SETTINGS,
    ...(raw || {}),
    reminderHours: raw?.reminderHours || DEFAULT_APT_SETTINGS.reminderHours,
  };
}

export function slotKey(branchId, specialistId, date, time) {
  const safe = String(time || '').replace(/[.#$[\]/]/g, '_');
  return `${branchId || 'x'}__${specialistId || 'any'}__${date || ''}__${safe}`;
}

export function makeToken() {
  return randomUUID().replace(/-/g, '');
}

export function appendHistory(apt, entry) {
  const history = Array.isArray(apt?.history) ? apt.history : [];
  return [...history, { at: Date.now(), ...entry }].slice(-40);
}

export function cleanText(value, max = 120) {
  return String(value ?? '').trim().slice(0, max);
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));
}

export function formatHourLabel(hour) {
  const h = Number(hour);
  const period = h < 12 ? 'ص' : 'م';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${String(display).padStart(2, '0')}:00 ${period}`;
}

export function parseTimeOffset(time) {
  const s = String(time || '').trim();
  const match = s.match(/(\d{1,2})(?::(\d{2}))?/);
  if (!match) return null;
  let h = Number(match[1]);
  const min = Number(match[2] || 0);
  if ((/م/.test(s) || /pm/i.test(s)) && h < 12) h += 12;
  if ((/ص/.test(s) || /am/i.test(s)) && h === 12) h = 0;
  if (h > 23) h = 23;
  return h + (Number.isFinite(min) ? min / 60 : 0);
}

function parseHolidayDates(value) {
  if (Array.isArray(value)) return value.map((s) => String(s).trim()).filter(Boolean);
  return String(value || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
}

/** Server-side mirror of slotsForBooking() from the client, with no browser imports. */
export function bookableSlots(schedules, branchId, specialistId, dateStr, aptSettings) {
  if (!dateStr || !branchId) return [];
  const clinicHolidays = parseHolidayDates(schedules?._clinicHolidays?.holidays);
  const legacyHolidays = parseHolidayDates(aptSettings?.holidays);
  if ([...clinicHolidays, ...legacyHolidays].includes(dateStr)) return [];

  const key = specialistId ? `${branchId}_${specialistId}` : null;
  const schedule = key ? schedules?.[key] : null;
  if (!schedule) return [];
  if (parseHolidayDates(schedule.holidays).includes(dateStr)) return [];

  const dayIdx = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
  const day = schedule[`day_${dayIdx}`];
  if (!day?.active) return [];
  const start = Number(day.start ?? 9);
  const end = Number(day.end ?? 17);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return [];
  const slots = [];
  for (let h = start; h < end; h += 1) slots.push(formatHourLabel(h));
  return slots;
}

function jerusalemClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type) => parts.find((p) => p.type === type)?.value || '';
  return {
    ymd: `${part('year')}-${part('month')}-${part('day')}`,
    minutes: Number(part('hour')) * 60 + Number(part('minute')),
  };
}

export function isFutureBookingSlot(dateStr, time, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const clock = jerusalemClock(now);
  if (dateStr < clock.ymd) return false;
  if (dateStr > clock.ymd) return true;
  const offset = parseTimeOffset(time);
  return offset != null && offset * 60 > clock.minutes;
}

export async function claimSlot(clinicId, key, appointmentId) {
  const result = await db().ref(`clinics/${clinicId}/slotLocks/${key}`).runTransaction((current) => {
    if (current && current.appointmentId && current.appointmentId !== appointmentId) return;
    return { appointmentId, at: Date.now() };
  });
  return result.committed && result.snapshot.val()?.appointmentId === appointmentId;
}

export async function releaseSlot(clinicId, key, appointmentId) {
  await db().ref(`clinics/${clinicId}/slotLocks/${key}`).runTransaction((current) => {
    if (!current) return null;
    if (current.appointmentId && current.appointmentId !== appointmentId) return current;
    return null;
  });
}

export async function bookedSlotKeys(clinicId, excludeId = '') {
  const snap = await db().ref(`clinics/${clinicId}/appointments`).get();
  const rows = snap.val() || {};
  return Object.entries(rows)
    .filter(([id, apt]) => id !== excludeId && !GONE_STATUSES.includes(apt?.status))
    .map(([, apt]) => slotKey(apt?.branchId, apt?.specialistId, apt?.date, apt?.time));
}

/** Normalizes and validates data that an unauthenticated visitor is allowed to submit. */
export function validatePublicAppointmentInput(data) {
  const clinicId = cleanText(data?.clinicId, 80);
  const customerName = cleanText(data?.customerName, 80);
  const phoneNumber = cleanText(data?.phoneNumber, 40);
  const service = cleanText(data?.service, 120);
  const serviceId = cleanText(data?.serviceId, 80);
  const specialistId = cleanText(data?.specialistId, 80);
  const specialistName = cleanText(data?.specialistName, 120);
  const branchId = cleanText(data?.branchId, 80);
  const branchName = cleanText(data?.branchName, 120);
  const date = cleanText(data?.date, 10);
  const time = cleanText(data?.time, 24);
  const campaignId = cleanText(data?.campaignId, 80);
  const digits = phoneNumber.replace(/\D/g, '');

  if (!/^[A-Za-z0-9_-]{3,80}$/.test(clinicId)) return { error: 'clinicId غير صالح' };
  if (customerName.length < 2) return { error: 'الاسم مطلوب' };
  if (digits.length < 7 || digits.length > 15) return { error: 'رقم الهاتف غير صالح' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'التاريخ غير صالح' };
  if (!time || time.length > 24) return { error: 'الوقت غير صالح' };
  if (!branchId) return { error: 'الفرع مطلوب' };

  return {
    value: {
      clinicId,
      customerName,
      phoneNumber,
      service,
      serviceId,
      specialistId,
      specialistName,
      branchId,
      branchName,
      date,
      time,
      campaignId,
    },
  };
}
