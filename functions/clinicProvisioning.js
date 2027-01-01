import { randomUUID } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { requireClinicAdmin } from './shared/clinicAuth.js';
import { cleanText, isValidEmail } from './shared/appointmentCore.js';
import {
  createDefaultBranch, createDefaultSchedule, createDefaultSections,
  ownerSpecialistFields, resolveMaxUsers, TRIAL_DAYS,
} from './shared/clinicDefaults.js';

const db = () => getDatabase();
const auth = () => getAuth();
const STAFF_CATEGORIES = ['laser', 'vitamins', 'cosmetica', 'beauty', 'all'];
// أنواع الصحة والجمال بس مفعّلة هسا؛ غيرها بينرفض وبيرجع للافتراضي
const PROVIDER_TYPES = [
  'aesthetic-clinic', 'skincare', 'dental', 'medical', 'lab',
  'pharmacy', 'salon', 'spa', 'fitness', 'photo-studio',
];

function assertPassword(password) {
  if (String(password || '').length < 8) {
    throw new HttpsError('invalid-argument', 'كلمة المرور يجب أن تكون 8 أحرف على الأقل');
  }
}

function mapAuthError(error, fallback) {
  if (error?.code === 'auth/email-already-exists' || error?.code === 'auth/email-already-in-use') {
    return new HttpsError('already-exists', 'هذا الإيميل مستخدم مسبقاً');
  }
  if (error?.code === 'auth/invalid-email') {
    return new HttpsError('invalid-argument', 'البريد الإلكتروني غير صالح');
  }
  if (error?.code === 'auth/weak-password') {
    return new HttpsError('invalid-argument', 'كلمة المرور ضعيفة جداً');
  }
  return error instanceof HttpsError ? error : new HttpsError('internal', fallback);
}

async function rollbackNewUser(uid, clinicId) {
  await auth().deleteUser(uid).catch(() => {});
  if (clinicId) {
    await Promise.all([
      db().ref(`clinics/${clinicId}`).remove().catch(() => {}),
      db().ref(`meta/clinics/${clinicId}`).remove().catch(() => {}),
    ]);
  }
}

/**
 * Creates the Auth user, clinic identity and tenant data in one trusted boundary.
 * The client never supplies clinicId, role or trial timestamps.
 */
// التسجيل بينادى من المتصفح قبل ما يكون في حساب، فالـCORS والوصول العام صريحين
// حتى الـpreflight ما يوقف إذا تغيّرت إعدادات المشروع الافتراضية.
export const registerClinic = onCall({
  cors: true,
  invoker: 'public',
  // App Check اختياري: بيشتغل بس لما سحر تفعّله بالكونسول وتحط المتغير.
  enforceAppCheck: process.env.APP_CHECK_ENFORCE === '1',
}, async (request) => {
  const data = request.data || {};
  const email = cleanText(data.email, 160).toLowerCase();
  const password = String(data.password || '');
  const clinicName = cleanText(data.clinicName, 120);
  const ownerName = cleanText(data.ownerName, 120);
  const phone = cleanText(data.phone, 40);
  const providerType = PROVIDER_TYPES.includes(data.providerType) ? data.providerType : 'aesthetic-clinic';
  const rawLoc = data.location && typeof data.location === 'object' ? data.location : null;
  const lat = Number(rawLoc?.lat); const lng = Number(rawLoc?.lng);
  const location = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
    ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, address: cleanText(rawLoc.address, 300) }
    : null;

  if (!isValidEmail(email)) throw new HttpsError('invalid-argument', 'البريد الإلكتروني غير صالح');
  assertPassword(password);
  if (!clinicName || !ownerName) throw new HttpsError('invalid-argument', 'اسم المحل واسم صاحب المحل مطلوبان');

  let userRecord;
  try {
    userRecord = await auth().createUser({ email, password, displayName: ownerName });
  } catch (error) {
    throw mapAuthError(error, 'تعذّر إنشاء الحساب');
  }

  const uid = userRecord.uid;
  const clinicId = `clinic_${Date.now()}_${randomId()}`;
  const now = Date.now();
  const trialEndsAt = now + TRIAL_DAYS * 24 * 60 * 60 * 1000;
  const activityRef = db().ref('platform/activity').push();
  const branchId = db().ref(`clinics/${clinicId}/branches`).push().key;

  const clinicInfo = {
    name: clinicName,
    providerType,
    providerGroup: 'health-beauty',
    ownerName,
    phone,
    createdAt: now,
    isActive: true,
    storeTheme: 'beauty',
    // الموقع بيبدأ مو منشور للعيادات الجديدة بس؛ القديمة بدون هالحقل بتضل منشورة
    websitePublished: false,
    sections: createDefaultSections(),
    ...(location ? { location } : {}),
  };

  try {
    await db().ref('/').update({
      [`meta/users/${uid}`]: {
        clinicId,
        role: 'admin',
        email,
        name: ownerName,
        ...ownerSpecialistFields(branchId),
        createdAt: now,
      },
      [`meta/clinics/${clinicId}`]: {
        name: clinicName,
        providerType,
        providerGroup: 'health-beauty',
        ownerEmail: email,
        ownerName,
        phone,
        plan: 'trial',
        createdAt: now,
        trialStartedAt: now,
        trialEndsAt,
        isActive: true,
        storeTheme: 'beauty',
        websitePublished: false,
        subscriptionStatus: 'trial',
        staffCount: 1,
        bookingCount: 0,
        clientCount: 0,
        orderCount: 0,
        lastActivityAt: now,
      },
      [`clinics/${clinicId}/info`]: clinicInfo,
      // الباقة/التجربة برا info العام: info بينقرأ من الموقع العام كعقدة وحدة.
      [`clinics/${clinicId}/private`]: {
        plan: 'trial',
        trialStartedAt: now,
        trialEndsAt,
        subscriptionStatus: 'trial',
        paymentStatus: 'none',
      },
      [`clinics/${clinicId}/ownerPrivate`]: { email },
      [`clinics/${clinicId}/users/${uid}`]: {
        email,
        name: ownerName,
        role: 'admin',
        ...ownerSpecialistFields(branchId),
        createdAt: now,
      },
      [`clinics/${clinicId}/branches/${branchId}`]: createDefaultBranch({ phone, now, location }),
      [`clinics/${clinicId}/scheduleSettings/${branchId}_${uid}`]: createDefaultSchedule(),
      [`platform/activity/${activityRef.key}`]: {
        type: 'clinic_registered',
        title: 'تسجيل عيادة جديدة',
        clinicId,
        clinicName,
        at: now,
      },
    });
  } catch (error) {
    await rollbackNewUser(uid, clinicId);
    throw mapAuthError(error, 'تعذّر حفظ بيانات العيادة');
  }

  return { ok: true, clinicId, uid };
});

function randomId() {
  return randomUUID().replace(/-/g, '').slice(0, 12);
}

/** Creates a worker Auth user and both identity records from the server only. */
export const createStaffUser = onCall(async (request) => {
  const data = request.data || {};
  const clinicId = cleanText(data.clinicId, 80);
  if (!clinicId) throw new HttpsError('invalid-argument', 'العيادة غير محددة');
  const { meta } = await requireClinicAdmin(request, clinicId);

  const name = cleanText(data.name, 120);
  const email = cleanText(data.email, 160).toLowerCase();
  const password = String(data.password || '');
  const category = STAFF_CATEGORIES.includes(data.category) ? data.category : 'laser';
  const branch = cleanText(data.branch, 80);
  if (!name || !branch) throw new HttpsError('invalid-argument', 'الاسم والفرع مطلوبان');
  if (!isValidEmail(email)) throw new HttpsError('invalid-argument', 'البريد الإلكتروني غير صالح');
  assertPassword(password);

  const [usersSnap, configSnap, infoSnap, privateSnap] = await Promise.all([
    db().ref(`clinics/${clinicId}/users`).get(),
    db().ref(`platform/planConfig`).get(),
    db().ref(`clinics/${clinicId}/info`).get(),
    db().ref(`clinics/${clinicId}/private`).get(),
  ]);
  const currentUsers = usersSnap.val() || {};
  const info = { ...(infoSnap.val() || {}), ...(privateSnap.val() || {}) };
  const planId = cleanText(info.plan, 40) || 'trial';
  if (meta.role !== 'support' && planId === 'trial' && info.trialEndsAt && Date.now() > Number(info.trialEndsAt)) {
    throw new HttpsError('failed-precondition', 'انتهت فترة التجربة. يلزم ترقية الباقة');
  }
  const maxUsers = resolveMaxUsers(planId, configSnap.val());
  if (meta.role !== 'support' && Object.keys(currentUsers).length >= maxUsers) {
    throw new HttpsError('resource-exhausted', `باقة ${planId} تسمح حتى ${maxUsers} حسابات`);
  }

  let userRecord;
  try {
    userRecord = await auth().createUser({ email, password, displayName: name });
  } catch (error) {
    throw mapAuthError(error, 'تعذّر إنشاء حساب الموظف');
  }

  const uid = userRecord.uid;
  const now = Date.now();
  try {
    await db().ref('/').update({
      [`clinics/${clinicId}/users/${uid}`]: {
        name,
        email,
        role: 'worker',
        category,
        branch,
        createdAt: now,
      },
      [`meta/users/${uid}`]: {
        clinicId,
        role: 'worker',
        email,
        name,
        category,
        branch,
      },
    });
  } catch (error) {
    await auth().deleteUser(uid).catch(() => {});
    await Promise.all([
      db().ref(`clinics/${clinicId}/users/${uid}`).remove().catch(() => {}),
      db().ref(`meta/users/${uid}`).remove().catch(() => {}),
    ]);
    throw mapAuthError(error, 'تعذّر حفظ بيانات الموظف');
  }

  return { ok: true, uid };
});

/** Removes a worker's Auth user and identity records; admins cannot be removed here. */
export const deleteStaffUser = onCall(async (request) => {
  const data = request.data || {};
  const clinicId = cleanText(data.clinicId, 80);
  const staffUid = cleanText(data.staffUid, 128);
  if (!clinicId || !staffUid) throw new HttpsError('invalid-argument', 'بيانات الحذف غير مكتملة');
  await requireClinicAdmin(request, clinicId);

  const snap = await db().ref(`meta/users/${staffUid}`).get();
  const target = snap.val() || {};
  if (target.clinicId !== clinicId || target.role !== 'worker') {
    throw new HttpsError('permission-denied', 'لا يمكن حذف هذا الحساب من هذه العيادة');
  }

  await auth().deleteUser(staffUid).catch((error) => {
    if (error?.code !== 'auth/user-not-found') throw error;
  });
  await db().ref('/').update({
    [`clinics/${clinicId}/users/${staffUid}`]: null,
    [`meta/users/${staffUid}`]: null,
  });
  return { ok: true };
});
