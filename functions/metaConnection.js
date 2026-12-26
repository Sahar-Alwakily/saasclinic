import { getDatabase } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireClinicAdmin } from './shared/clinicAuth.js';
import { encryptSecret, wrapConfigured } from './secrets.js';

const db = () => getDatabase();

function clean(value, max = 160) {
  return String(value || '').trim().slice(0, max);
}

/** Stores Meta credentials encrypted under clinics/{id}/secrets/meta; no secret is written to messaging. */
export const saveMetaConnection = onCall(async (request) => {
  const clinicId = clean(request.data?.clinicId, 80);
  await requireClinicAdmin(request, clinicId);
  if (!wrapConfigured()) {
    console.error('saveMetaConnection: wrap key not configured');
    return { ok: false, error: 'خدمة واتساب غير مفعّلة بعد، كلّم الدعم' };
  }

  const phoneNumberId = clean(request.data?.phoneNumberId, 80);
  const wabaId = clean(request.data?.wabaId, 80);
  const accessToken = clean(request.data?.accessToken, 4000);
  const appSecret = clean(request.data?.appSecret, 4000);
  const verifyToken = clean(request.data?.verifyToken, 160);
  const displayNumber = clean(request.data?.displayNumber, 80);
  if (!phoneNumberId || !wabaId || !accessToken || !appSecret || !verifyToken) {
    throw new HttpsError('invalid-argument', 'بيانات ميتا ناقصة');
  }

  const now = Date.now();
  const secretPatch = {
    phoneNumberId,
    wabaId,
    accessTokenEnc: encryptSecret(accessToken),
    appSecretEnc: encryptSecret(appSecret),
    verifyTokenEnc: encryptSecret(verifyToken),
    updatedAt: now,
  };
  await db().ref(`clinics/${clinicId}/secrets/meta`).set(secretPatch);
  await db().ref(`clinics/${clinicId}/messaging`).update({
    provider: 'meta',
    displayNumber,
    meta: {
      phoneNumberId,
      wabaId,
      verifyToken,
      hasAccessToken: true,
      hasAppSecret: true,
    },
    metaVerifiedAt: now,
    updatedAt: now,
  });
  return { ok: true, phoneNumberId, wabaId, displayNumber, verifyToken };
});
