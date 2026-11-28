import { httpsCallable } from 'firebase/functions';
import { functions } from '../APIFirebase/firebase';
import { reminderBody, waDigits } from './appointmentOps';
import { hoursKeyToEventId } from './waReminderTemplates';
import { canUseWaMeFallback } from './waFallback';

export async function deliverAppointmentReminder({
  clinicId,
  clinicName,
  apt,
  hoursKey,
  eventId,
  openWaMeOnFallback = true,
}) {
  const event = eventId || hoursKeyToEventId(hoursKey);
  if (!apt?.id || !clinicId || !event) return { channel: 'none', error: 'missing' };

  try {
    const fn = httpsCallable(functions, 'sendClinicWaReminder');
    const res = await fn({ clinicId, appointmentId: apt.id, hoursKey: hoursKey ?? null, eventId: event });
    const data = res.data || {};
    if (data.ok) return { channel: 'twilio', ...data };
    if (canUseWaMeFallback(data) && openWaMeOnFallback && apt.phoneNumber) {
      const body = reminderBody(clinicName, apt, clinicId);
      window.open(`https://wa.me/${waDigits(apt.phoneNumber)}?text=${encodeURIComponent(body)}`, '_blank');
      return { channel: 'wa.me', fallback: true, ...data };
    }
    if (data.skipped) return { channel: 'blocked', ...data };
    return { channel: 'none', ...data };
  } catch (err) {
    // Auth/validation/network errors are surfaced; they are not provider-unavailable fallbacks.
    return { channel: 'none', error: err.message };
  }
}

export async function deliverUtilityNotice({ clinicId, eventId, toPhone, vars, idempotencyKey }) {
  const phone = String(toPhone || '').trim().replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return { ok: false, skipped: 'not_e164' };
  try {
    const fn = httpsCallable(functions, 'sendClinicUtilityNotice');
    const res = await fn({ clinicId, eventId, toPhone: phone, vars, idempotencyKey });
    return res.data || {};
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
