import { getDatabase } from 'firebase-admin/database';
import { HttpsError } from 'firebase-functions/v2/https';

const db = () => getDatabase();

/** Reads a caller's trusted clinic membership from the Admin-owned meta tree. */
export async function clinicMetaForUid(uid) {
  if (!uid) return null;
  const snap = await db().ref(`meta/users/${uid}`).get();
  return snap.val() || null;
}

export async function requireClinicMember(request, clinicId) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'يلزم تسجيل الدخول');
  const meta = await clinicMetaForUid(uid);
  if (!meta?.clinicId || meta.clinicId !== clinicId) {
    throw new HttpsError('permission-denied', 'لا صلاحية على هذه العيادة');
  }
  return { uid, meta };
}

/** Admin/support gate for settings that must never be written by a regular worker. */
export async function requireClinicAdmin(request, clinicId) {
  const caller = await requireClinicMember(request, clinicId);
  if (caller.meta.role !== 'admin' && caller.meta.role !== 'support') {
    throw new HttpsError('permission-denied', 'هذه العملية للمديرة فقط');
  }
  return caller;
}

/** Platform-superadmin gate for ownerless platform nodes and cross-clinic operations. */
export async function requireSuperAdmin(request) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'يلزم تسجيل الدخول');
  const snap = await db().ref(`meta/superAdmins/${uid}`).get();
  if (!snap.exists()) throw new HttpsError('permission-denied', 'هذه العملية للسوبر أدمن');
  return uid;
}
