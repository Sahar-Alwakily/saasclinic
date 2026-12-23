import { getDatabase } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireClinicAdmin } from './shared/clinicAuth.js';
import { leafPatch, validateOfferForApprove } from './shared/winbackCore.js';

const db = () => getDatabase();

function assertKey(value, label) {
  const key = String(value || '').replace(/[.#$[\]/]/g, '').slice(0, 80);
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(key)) {
    throw new HttpsError('invalid-argument', `${label} غير صالحة`);
  }
  return key;
}

/** Approval state is written only here; clients may create offers but cannot approve them. */
export const approveWinbackOffer = onCall(async (request) => {
  const clinicId = assertKey(request.data?.clinicId, 'العيادة');
  const offerId = assertKey(request.data?.offerId, 'العرض');
  const caller = await requireClinicAdmin(request, clinicId);

  const offerRef = db().ref(`clinics/${clinicId}/winbackOffers/${offerId}`);
  const snap = await offerRef.get();
  if (!snap.exists()) throw new HttpsError('not-found', 'العرض غير موجود');
  const offer = snap.val() || {};
  if (offer.adminApproved === true) return { ok: true, alreadyApproved: true };
  const invalid = validateOfferForApprove(offer);
  if (invalid) throw new HttpsError('invalid-argument', invalid);

  const now = Date.now();
  const by = String(request.auth?.email || caller.uid).slice(0, 160);
  const patch = {
    adminApproved: true,
    approvedAt: now,
    approvedBy: by,
    approvedByUid: caller.uid,
  };
  const auditKey = db().ref(`clinics/${clinicId}/adminAudit`).push().key;
  // Leaf paths only: a partial object at the offer node would wipe title/value/usedBy.
  await db().ref('/').update({
    ...leafPatch(`clinics/${clinicId}/winbackOffers/${offerId}`, patch),
    [`clinics/${clinicId}/adminAudit/${auditKey}`]: {
      action: 'winback_offer_approved',
      title: `اعتماد العرض: ${String(offer.title || offerId).slice(0, 120)}`,
      by,
      at: now,
    },
  });
  return { ok: true, ...patch };
});
