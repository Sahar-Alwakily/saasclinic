import { comparisonWindows, toYmd } from './clinicInsights';
import { parseTimeOffset } from './timeParse';

const DAY_MS = 86400000;

/** Percent change. Null when the previous period is zero — a percent off zero is not an honest trend. */
export function percentDelta(curr, prev) {
  if (typeof curr !== 'number' || typeof prev !== 'number') return null;
  if (!Number.isFinite(curr) || !Number.isFinite(prev)) return null;
  if (prev === 0) return null;
  return Math.round(((curr - prev) / Math.abs(prev)) * 100);
}

function inYmd(ymd, start, end) {
  return !!ymd && ymd >= start && ymd <= end;
}

function live(apt) {
  return apt && apt.status !== 'cancelled';
}

export function todayAppointmentStats(appointments = [], now = new Date()) {
  const today = toYmd(now);
  const prevDate = new Date(now);
  prevDate.setDate(prevDate.getDate() - 7);
  const prev = toYmd(prevDate);
  const countOn = (ymd) => appointments.filter((a) => a.date === ymd && live(a)).length;
  const count = countOn(today);
  return { count, delta: percentDelta(count, countOn(prev)) };
}

function createdInWindow(customers, start, end) {
  const startMs = new Date(`${start}T00:00:00`).getTime();
  const endMs = new Date(`${end}T23:59:59.999`).getTime();
  return customers.filter((c) => {
    const t = Number(c.createdAt);
    return Number.isFinite(t) && t >= startMs && t <= endMs;
  }).length;
}

export function newPatientStats(customers = [], now = new Date()) {
  const w = comparisonWindows(now);
  const count = createdInWindow(customers, w.thisStart, w.thisEnd);
  const prev = createdInWindow(customers, w.prevStart, w.prevEnd);
  return { count, delta: percentDelta(count, prev) };
}

function noShowIn(appointments, start, end) {
  return appointments.filter((a) => a.status === 'noshow' && inYmd(a.date, start, end)).length;
}

export function noShowStats(appointments = [], now = new Date()) {
  const w = comparisonWindows(now);
  const count = noShowIn(appointments, w.thisStart, w.thisEnd);
  const prev = noShowIn(appointments, w.prevStart, w.prevEnd);
  return { count, delta: percentDelta(count, prev) };
}

function paidOrder(order) {
  if (!order || order.paymentStatus !== 'paid' || order.status === 'cancelled') return null;
  const total = Number(order.total);
  const at = Number(order.paidAt || order.createdAt);
  if (!Number.isFinite(total) || total < 0 || !Number.isFinite(at) || at <= 0) return null;
  const ymd = toYmd(new Date(at));
  if (!ymd) return null;
  return { total, ymd };
}

function paidSum(orders, start, end) {
  return orders.reduce((sum, order) => {
    const paid = paidOrder(order);
    if (!paid || !inYmd(paid.ymd, start, end)) return sum;
    return sum + paid.total;
  }, 0);
}

/** Month income is paid product orders only. Session prices are not stored as revenue. */
export function monthIncomeStats(orders = [], now = new Date()) {
  const w = comparisonWindows(now);
  const amount = paidSum(orders, w.thisStart, w.thisEnd);
  const prev = paidSum(orders, w.prevStart, w.prevEnd);
  return { amount, delta: percentDelta(amount, prev) };
}

export function formatShekel(amount) {
  const n = Math.round(Number(amount) || 0);
  return `${n.toLocaleString('en-US')} ₪`;
}

export function appointmentsTodayPhrase(count) {
  if (count === 0) return 'ما عندك مواعيد اليوم';
  if (count === 1) return 'عندك اليوم موعد';
  if (count === 2) return 'عندك اليوم موعدين';
  if (count >= 3 && count <= 10) return `عندك اليوم ${count} مواعيد`;
  return `عندك اليوم ${count} موعد`;
}

export function unconfirmedTomorrowPhrase(count) {
  if (count === 1) return 'موعد بكرا لسّا ما تأكد';
  return `${count} ما أكّدوا موعد بكرا`;
}

export function lapsedPhrase(count) {
  if (count === 1) return 'مريض واحد ما رجع من ٣ شهور';
  if (count === 2) return 'مريضين ما رجعوا من ٣ شهور';
  return `${count} مرضى ما رجعوا من ٣ شهور`;
}

export function reviewPhrase(count) {
  if (count === 1) return 'تقييم جديد بانتظار الرد';
  if (count === 2) return 'تقييمين جديدين بانتظار الرد';
  return `${count} تقييمات جديدة بانتظار الرد`;
}

export function formatTimelineTime(time) {
  const offset = parseTimeOffset(time);
  if (offset == null) return time ? String(time) : '—';
  const h = Math.floor(offset + 1e-6);
  const m = Math.round((offset - h) * 60);
  const minutes = m === 60 ? 0 : m;
  const hours = m === 60 ? h + 1 : h;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function sortAppointmentsByTime(list = []) {
  return [...list].sort((a, b) => {
    const ao = parseTimeOffset(a.time);
    const bo = parseTimeOffset(b.time);
    if (ao == null && bo == null) return String(a.time || '').localeCompare(String(b.time || ''));
    if (ao == null) return 1;
    if (bo == null) return -1;
    return ao - bo || String(a.customerName || '').localeCompare(String(b.customerName || ''), 'ar');
  });
}

export function tomorrowUnconfirmed(appointments = [], now = new Date()) {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  const ymd = toYmd(next);
  return appointments.filter((a) => a.date === ymd && a.status === 'pending');
}

function canonicalPhone(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('972')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d;
}

function samePhone(a, b) {
  const da = canonicalPhone(a);
  const db = canonicalPhone(b);
  return da.length >= 8 && da === db;
}

function customerName(c) {
  return `${c.firstName || ''} ${c.lastName || ''}`.replace(/\s+/g, ' ').trim();
}

function stampMs(raw) {
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number') return raw > 0 ? raw : 0;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) && t > 0 ? t : 0;
}

function lastVisitMs(customer, related) {
  let last = 0;
  (customer.sessions || []).forEach((s) => {
    last = Math.max(last, stampMs(s.recordedAt || s.date || s.createdAt));
  });
  related.forEach((a) => {
    if (a.status !== 'attended' || !a.date) return;
    last = Math.max(last, stampMs(`${a.date}T12:00:00`));
  });
  return last;
}

/** Patients with a recorded visit older than `days` and nothing since, including no upcoming booking. */
export function lapsedPatients(customers = [], appointments = [], now = new Date(), days = 90) {
  const cutoff = now.getTime() - days * DAY_MS;
  const cutoffYmd = toYmd(new Date(cutoff));
  return customers.filter((c) => {
    const name = customerName(c);
    const related = appointments.filter((a) => samePhone(c.phone, a.phoneNumber) || (name && a.customerName && String(a.customerName).replace(/\s+/g, ' ').trim() === name));
    const last = lastVisitMs(c, related);
    if (!last || last >= cutoff) return false;
    const comingBack = related.some((a) => a.status !== 'cancelled' && a.date && cutoffYmd && a.date >= cutoffYmd);
    return !comingBack;
  });
}

const REPLY_KEYS = ['reply', 'replyText', 'response', 'staffReply'];

export function reviewAwaitingReply(review) {
  if (!review || typeof review !== 'object') return false;
  if (review.repliedAt || review.answeredAt) return false;
  return !REPLY_KEYS.some((key) => {
    const value = review[key];
    return typeof value === 'string' ? value.trim().length > 0 : !!value;
  });
}

export function unrepliedReviews(reviews = []) {
  return reviews
    .filter(reviewAwaitingReply)
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

export function reviewSummary(review = {}) {
  const text = review.comment || review.text || review.body || review.message || review.content || '';
  const name = review.name || review.authorName || review.customerName || 'مراجع';
  const rating = Number(review.rating);
  return {
    text: String(text).trim(),
    name: String(name),
    rating: Number.isFinite(rating) ? rating : null,
  };
}

export function greetingForHour(hour) {
  return hour < 12 ? 'صباح الخير' : 'مساء الخير';
}
