import crypto from 'node:crypto';
import { getDatabase } from 'firebase-admin/database';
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

function offerClosedReason(offer, now) {
  if (!offer) return 'not-found';
  if (offer.active === false || offer.status === 'closed') return 'closed';
  const expiresAt = Number(offer.expiresAt) || (offer.expiresAt ? Date.parse(offer.expiresAt) : 0);
  if (expiresAt && expiresAt <= now) return 'expired';
  return '';
}

/** Public acceptance endpoint with validation, dedupe and rate limiting. */
export const acceptGroupOffer = onCall(async (request) => {
  const clinicId = assertId(request.data?.clinicId, 'العيادة');
  const offerId = assertId(request.data?.offerId, 'العرض');
  const { cleanName, cleanPhone } = acceptKey(request.data?.name, request.data?.phone);

  const offerRef = db().ref(`clinics/${clinicId}/groupOffers/${offerId}`);
  const snap = await offerRef.get();
  if (!snap.exists()) throw new HttpsError('not-found', 'العرض غير موجود');

  await consumeRateLimit(clinicId, offerId, cleanPhone);

  // فحص الانتهاء والسقف والتكرار والإضافة والعدّاد كلها داخل معاملة وحدة
  // على عقدة العرض، حتى تسجيلين بنفس اللحظة ما يتجاوزوا السقف.
  const now = Date.now();
  let reason = '';
  const result = await offerRef.transaction((offer) => {
    reason = '';
    if (!offer) { reason = 'not-found'; return undefined; }
    const closed = offerClosedReason(offer, now);
    if (closed) { reason = closed; return undefined; }
    const accepts = offer.accepts || {};
    if (accepts[cleanPhone]) { reason = 'already'; return undefined; }
    const goal = Number(offer.goal) || 10;
    const count = Object.keys(accepts).length;
    if (count >= goal) { reason = 'full'; return undefined; }
    return {
      ...offer,
      accepts: { ...accepts, [cleanPhone]: { name: cleanName, phone: cleanPhone, at: now } },
      acceptsCount: count + 1,
    };
  });

  if (!result.committed) {
    if (reason === 'already') throw new HttpsError('already-exists', 'هذا الرقم سجّل موافقته من قبل');
    if (reason === 'full') throw new HttpsError('failed-precondition', 'اكتمل العدد');
    if (reason === 'expired') throw new HttpsError('failed-precondition', 'انتهى العرض');
    if (reason === 'not-found') throw new HttpsError('not-found', 'العرض غير موجود');
    throw new HttpsError('failed-precondition', 'العرض غير متاح');
  }
  return { ok: true, key: cleanPhone, count: result.snapshot.val()?.acceptsCount };
});
