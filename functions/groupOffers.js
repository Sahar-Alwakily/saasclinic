import crypto from 'node:crypto';
import { getDatabase, ServerValue } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const db = () => getDatabase();

function pathKey(value, max = 100) {
  return String(value || '').replace(/[.#$[\]/]/g, '').slice(0, max);
}

function assertId(value, label, min = 3) {
  const clean = pathKey(value, 80);
  if (!new RegExp(`^[A-Za-z0-9_-]{${min},80}$`).test(clean)) {
    throw new HttpsError('invalid-argument', `${label} غير صالح`);
  }
  return clean;
}

function acceptKey(name, phone) {
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  if (cleanPhone.length < 8 || cleanPhone.length > 15) {
    throw new HttpsError('invalid-argument', 'رقم الهاتف غير صالح');
  }
  const cleanName = String(name || '').trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new HttpsError('invalid-argument', 'الاسم مطلوب');
  }
  return { cleanName, cleanPhone };
}

/** Basic anonymous abuse control; the trusted function is the only writer. */
async function consumeRateLimit(clinicId, offerId, phone) {
  const fingerprint = crypto.createHash('sha256')
    .update(`${clinicId}:${offerId}:${phone}`)
    .digest('hex');
  const ref = db().ref(`platform/rateLimits/groupOfferAccepts/${fingerprint}`);
  const now = Date.now();
  const current = (await ref.get()).val() || {};
  if (current.expiresAt > now && Number(current.count || 0) >= 3) {
    throw new HttpsError('resource-exhausted', 'تم تسجيل عدة محاولات. حاول لاحقاً');
  }
  await ref.transaction((value) => {
    const prev = value && value.expiresAt > now ? value : { count: 0, expiresAt: now + 10 * 60 * 1000 };
    return { count: Number(prev.count || 0) + 1, expiresAt: prev.expiresAt, updatedAt: now };
  });
}

/** Public acceptance endpoint with validation, dedupe and rate limiting. */
export const acceptGroupOffer = onCall(async (request) => {
  const clinicId = assertId(request.data?.clinicId, 'العيادة');
  const offerId = assertId(request.data?.offerId, 'العرض');
  const { cleanName, cleanPhone } = acceptKey(request.data?.name, request.data?.phone);

  const offerRef = db().ref(`clinics/${clinicId}/groupOffers/${offerId}`);
  const snap = await offerRef.get();
  if (!snap.exists()) throw new HttpsError('not-found', 'العرض غير موجود');
  const offer = snap.val() || {};
  if (offer.active === false || offer.status === 'closed') {
    throw new HttpsError('failed-precondition', 'العرض غير متاح');
  }
  const goal = Number(offer.goal) || 10;
  const accepts = offer.accepts || {};
  const existingCount = Object.keys(accepts).length;
  if (existingCount >= goal) {
    throw new HttpsError('failed-precondition', 'اكتمل العدد');
  }
  if (accepts[cleanPhone]) {
    throw new HttpsError('already-exists', 'هذا الرقم سجّل موافقته من قبل');
  }

  await consumeRateLimit(clinicId, offerId, cleanPhone);
  const result = await offerRef.child(`accepts/${cleanPhone}`).transaction((current) => {
    if (current) return; // abort: already registered
    return { name: cleanName, phone: cleanPhone, at: ServerValue.timestamp };
  });
  if (!result.committed) {
    throw new HttpsError('already-exists', 'هذا الرقم سجّل موافقته من قبل');
  }
  // accepts (names/phones) is owner-only in the rules; the public sees only
  // this counter. Backfills from the real list when the counter is missing.
  const countResult = await offerRef.child('acceptsCount').transaction((current) => (
    current == null ? existingCount + 1 : Number(current) + 1
  ));
  return { ok: true, key: cleanPhone, count: countResult.snapshot.val() };
});
