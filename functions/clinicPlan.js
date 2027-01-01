import { getDatabase } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireSuperAdmin } from './shared/clinicAuth.js';

const db = () => getDatabase();
const PLAN_IDS = ['trial', 'starter', 'pro', 'business'];
const TRIAL_DAYS = 14;

function assertClinicId(value) {
  const clinicId = String(value || '').replace(/[.#$[\]/]/g, '').slice(0, 80);
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(clinicId)) {
    throw new HttpsError('invalid-argument', 'العيادة غير صالحة');
  }
  return clinicId;
}

/** Superadmin-only plan assignment. Clients cannot write plan/trial fields in RTDB rules. */
export const setClinicPlan = onCall(async (request) => {
  const adminUid = await requireSuperAdmin(request);
  const clinicId = assertClinicId(request.data?.clinicId);
  const planId = String(request.data?.planId || '');
  if (!PLAN_IDS.includes(planId)) throw new HttpsError('invalid-argument', 'باقة غير صالحة');

  const infoRef = db().ref(`clinics/${clinicId}/info`);
  const snap = await infoRef.get();
  if (!snap.exists()) throw new HttpsError('not-found', 'العيادة غير موجودة');

  const now = Date.now();
  const patch = {
    plan: planId,
    subscriptionStatus: planId === 'trial' ? 'trial' : 'active',
    pendingPlanRequest: null,
    planUpdatedAt: now,
    planUpdatedBy: adminUid,
  };
  if (planId === 'trial') {
    patch.trialStartedAt = now;
    patch.trialEndsAt = now + TRIAL_DAYS * 24 * 60 * 60 * 1000;
  }
  await db().ref(`clinics/${clinicId}/private`).update(patch);
  // تنظيف الحقول الحساسة القديمة من info العام + مزامنة meta.
  await db().ref('/').update({
    [`clinics/${clinicId}/info/plan`]: null,
    [`clinics/${clinicId}/info/trialStartedAt`]: null,
    [`clinics/${clinicId}/info/trialEndsAt`]: null,
    [`clinics/${clinicId}/info/subscriptionStatus`]: null,
    [`clinics/${clinicId}/info/paymentStatus`]: null,
    [`meta/clinics/${clinicId}/plan`]: patch.plan,
    [`meta/clinics/${clinicId}/subscriptionStatus`]: patch.subscriptionStatus,
    ...(patch.trialStartedAt ? { [`meta/clinics/${clinicId}/trialStartedAt`]: patch.trialStartedAt } : {}),
    ...(patch.trialEndsAt ? { [`meta/clinics/${clinicId}/trialEndsAt`]: patch.trialEndsAt } : {}),
  });
  const auditKey = db().ref(`clinics/${clinicId}/adminAudit`).push().key;
  await db().ref('/').update({
    [`clinics/${clinicId}/adminAudit/${auditKey}`]: {
      action: 'plan_changed',
      title: `تم تعيين باقة ${planId}`,
      by: request.auth?.email || adminUid,
      at: now,
    },
    [`platform/auditLog/plan_${clinicId}_${now}`]: {
      type: 'plan_changed',
      title: `تعيين باقة ${planId} على ${snap.val()?.name || clinicId}`,
      clinicId,
      by: request.auth?.email || adminUid,
      at: now,
    },
  });
  return { ok: true, planId, trialEndsAt: patch.trialEndsAt || null };
});
