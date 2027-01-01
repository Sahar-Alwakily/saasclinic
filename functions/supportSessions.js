import { getDatabase, ServerValue } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { makeToken } from './shared/appointmentCore.js';
import { requireSuperAdmin } from './shared/clinicAuth.js';

const db = () => getDatabase();

function assertToken(value) {
  const token = String(value || '').replace(/[.#$[\]/]/g, '').slice(0, 100);
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(token)) {
    throw new HttpsError('invalid-argument', 'جلسة الدعم غير صالحة');
  }
  return token;
}

function assertClinicId(value) {
  const clinicId = String(value || '').replace(/[.#$[\]/]/g, '').slice(0, 80);
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(clinicId)) {
    throw new HttpsError('invalid-argument', 'العيادة غير صالحة');
  }
  return clinicId;
}

async function readSession(token) {
  const snap = await db().ref(`platform/supportSessions/${token}`).get();
  if (!snap.exists()) throw new HttpsError('not-found', 'جلسة الدعم غير موجودة');
  return { key: token, ...(snap.val() || {}) };
}

function assertOwnSession(session, uid) {
  if (session.adminUid !== uid) {
    throw new HttpsError('permission-denied', 'هذه الجلسة مربوطة بحساب آخر');
  }
}

function assertLiveSession(session, now = Date.now()) {
  if (session.status === 'ended' || session.status === 'revoked') {
    throw new HttpsError('failed-precondition', 'انتهت جلسة الدعم');
  }
  if (session.expiresAt && session.expiresAt <= now) {
    throw new HttpsError('failed-precondition', 'انتهت صلاحية جلسة الدعم');
  }
}

async function writeAudit(entries) {
  const now = Date.now();
  const updates = {};
  Object.entries(entries).forEach(([key, entry]) => {
    updates[`platform/auditLog/${key}`] = { ...entry, at: now, createdAt: ServerValue.timestamp };
  });
  if (Object.keys(entries).length) await db().ref('/').update(updates);
}

/** Superadmin-only creation; the token is returned once and grants no client write access. */
export const createSupportSession = onCall(async (request) => {
  const adminUid = await requireSuperAdmin(request);
  const clinicId = assertClinicId(request.data?.clinicId);
  const infoSnap = await db().ref(`clinics/${clinicId}/info`).get();
  if (!infoSnap.exists()) throw new HttpsError('not-found', 'العيادة غير موجودة');
  if (infoSnap.val()?.isActive === false) throw new HttpsError('failed-precondition', 'العيادة متوقفة');

  const minutes = Math.min(240, Math.max(5, Number(request.data?.durationMinutes) || 30));
  const now = Date.now();
  const token = makeToken();
  const session = {
    token,
    clinicId,
    clinicName: String(infoSnap.val()?.name || clinicId).slice(0, 120),
    adminUid,
    adminEmail: String(request.auth?.email || '').slice(0, 160),
    status: 'created',
    createdAt: now,
    expiresAt: now + minutes * 60 * 1000,
  };
  await db().ref(`platform/supportSessions/${token}`).set(session);
  await writeAudit({
    [`session_${token}`]: {
      type: 'impersonate_create',
      title: `إنشاء جلسة دعم على ${session.clinicName}`,
      clinicId,
      clinicName: session.clinicName,
      by: session.adminEmail,
    },
  });
  return { ok: true, token, impersonateUrl: `/impersonate/${token}`, expiresAt: session.expiresAt };
});

/** Starts an existing session; all state/audit writes happen inside the trusted function. */
export const startSupportSession = onCall(async (request) => {
  const uid = await requireSuperAdmin(request);
  const token = assertToken(request.data?.token);
  const session = await readSession(token);
  assertOwnSession(session, uid);
  assertLiveSession(session);

  const now = Date.now();
  const patch = {
    status: 'active',
    startedAt: session.startedAt || now,
    lastStartedAt: now,
  };
  const clinicAuditKey = db().ref(`clinics/${session.clinicId}/adminAudit`).push().key;
  // مسارات ورقية بس: كتابة patch كعقدة كاملة كانت بتمسح الجلسة
  // (clinicId/adminUid/expiresAt) عند بدئها.
  await db().ref('/').update({
    [`platform/supportSessions/${token}/status`]: patch.status,
    [`platform/supportSessions/${token}/startedAt`]: patch.startedAt,
    [`platform/supportSessions/${token}/lastStartedAt`]: patch.lastStartedAt,
    [`platform/auditLog/session_${token}_start_${now}`]: {
      type: 'impersonate_start',
      title: `بدأت جلسة دعم على ${session.clinicName || session.clinicId}`,
      clinicId: session.clinicId,
      clinicName: session.clinicName || '',
      by: session.adminEmail || request.auth?.email || '',
      at: now,
    },
    [`clinics/${session.clinicId}/adminAudit/${clinicAuditKey}`]: {
      action: 'impersonate_start',
      title: 'دخول مسؤولة دعم إلى لوحة العيادة',
      by: session.adminEmail || request.auth?.email || '',
      at: now,
    },
  });
  return { ok: true, session: { ...session, ...patch } };
});

/** Clinic admins/supporters report their own UI actions; the server writes both audit trails. */
export const recordSupportAudit = onCall(async (request) => {
  const uid = await requireSuperAdmin(request);
  const token = assertToken(request.data?.token);
  const session = await readSession(token);
  assertOwnSession(session, uid);
  assertLiveSession(session);
  const clinicId = assertClinicId(request.data?.clinicId);
  if (session.clinicId !== clinicId) throw new HttpsError('permission-denied', 'الجلسة غير مرتبطة بهذه العيادة');

  const now = Date.now();
  const action = String(request.data?.action || '').replace(/[.#$[\]/]/g, '').slice(0, 60) || 'support_action';
  const title = String(request.data?.title || '').slice(0, 200) || 'تعديل أثناء جلسة دعم';
  const by = session.adminEmail || request.auth?.email || '';
  const auditKey = db().ref('platform/auditLog').push().key;
  const clinicAuditKey = db().ref(`clinics/${clinicId}/adminAudit`).push().key;
  await db().ref('/').update({
    [`platform/auditLog/${auditKey}`]: {
      type: 'support_write', action, title, clinicId, by, at: now,
    },
    [`clinics/${clinicId}/adminAudit/${clinicAuditKey}`]: { action, title, by, at: now },
  });
  return { ok: true };
});

/** Ends the session and records the audit entry server-side. */
export const endSupportSession = onCall(async (request) => {
  const uid = await requireSuperAdmin(request);
  const token = assertToken(request.data?.token);
  const snap = await db().ref(`platform/supportSessions/${token}`).get();
  if (!snap.exists()) return { ok: true };
  const session = { key: token, ...(snap.val() || {}) };
  assertOwnSession(session, uid);
  if (session.status === 'ended') return { ok: true };

  const now = Date.now();
  await db().ref('/').update({
    [`platform/supportSessions/${token}/status`]: 'ended',
    [`platform/supportSessions/${token}/endedAt`]: now,
    [`platform/auditLog/session_${token}_end_${now}`]: {
      type: 'impersonate_end',
      title: 'إنهاء جلسة دعم',
      clinicId: session.clinicId || null,
      clinicName: session.clinicName || '',
      by: session.adminEmail || request.auth?.email || '',
      at: now,
    },
  });
  return { ok: true };
});
