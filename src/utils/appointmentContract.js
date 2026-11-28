// CANONICAL APPOINTMENT CONTRACT — keep this file byte-for-byte in sync with:
//   clinicai/mobile/src/services/appointmentContract.js
//date: YYYY-MM-DD (local day) · time: HH:mm or the web label "HH:00 ص/م" · status: pending/confirmed/...
// Both the web dashboard and the Waraf mobile app must write these field names.

export const APPOINTMENT_FIELDS = Object.freeze([
  'customerName', 'phoneNumber', 'date', 'time', 'status',
]);

export function toYmd(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysYmd(ymd, n) {
  const d = new Date(`${String(ymd || '').slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + Number(n || 0));
  return toYmd(d);
}

// Accepts 24h "15:00" or Arabic/AM-PM labels; returns canonical 24h "HH:mm".
export function normalizeTime(value) {
  const s = String(value || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})\s*(ص|م|am|pm)?$/i);
  if (!m) return '';
  let h = Number(m[1]);
  const min = Number(m[2]);
  const suffix = String(m[3] || '').toLowerCase();
  if (suffix === 'م' || suffix === 'pm') { if (h < 12) h += 12; }
  if (suffix === 'ص' || suffix === 'am') { if (h === 12) h = 0; }
  if (h > 23 || min > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function buildAppointment(input = {}) {
  const patientName = String(input.patientName || '').trim();
  const patientPhone = String(input.patientPhone ?? input.phoneNumber ?? '').trim();
  return {
    customerName: String(input.customerName || patientName || 'مريض ورف').trim(),
    phoneNumber: String(input.phoneNumber ?? patientPhone ?? '').trim(),
    patientName,
    patientPhone,
    patientUid: String(input.patientUid || '').trim(),
    customerId: String(input.customerId || '').trim(),
    service: String(input.service || 'حجز ورف').trim(),
    date: String(input.date || '').trim(),
    time: normalizeTime(input.time),
    status: String(input.status || 'pending').trim(),
    notes: String(input.notes || '').trim(),
    payment: String(input.payment || '').trim(),
    source: String(input.source || 'glow').trim(),
    createdAt: input.createdAt || Date.now(),
    ...(input.extra || {}),
  };
}

export function isValidAppointment(value) {
  if (!value || typeof value !== 'object') return false;
  return APPOINTMENT_FIELDS.every((k) => typeof value[k] === 'string' && value[k].trim().length > 0)
    && /^\d{4}-\d{2}-\d{2}$/.test(value.date)
    && /^\d{1,2}:\d{2}/.test(value.time);
}
