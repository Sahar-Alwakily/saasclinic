/**
 * Out-of-band bootstrap for the first platform superadmin.
 *
 * Usage (operator machine, never from the browser):
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/service-account.json \
 *   FIREBASE_DATABASE_URL=https://<project>-default-rtdb.firebaseio.com \
 *   npm run seed:superadmin -- <firebase-auth-uid>
 *
 * The RTDB rule for meta/superAdmins/{uid} deliberately allows writes only
 * from an existing superadmin or the Admin SDK, so self-registration is impossible.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';

const uid = String(process.argv[2] || '').trim();
const databaseURL = String(process.env.FIREBASE_DATABASE_URL || '').trim();

if (!uid || !/^[A-Za-z0-9_-]{6,128}$/.test(uid)) {
  console.error('Usage: npm run seed:superadmin -- <firebase-auth-uid>');
  process.exit(1);
}
if (!databaseURL) {
  console.error('FIREBASE_DATABASE_URL is required');
  process.exit(1);
}

initializeApp({ credential: applicationDefault(), databaseURL });

try {
  await getDatabase().ref(`meta/superAdmins/${uid}`).update({
    createdAt: Date.now(),
    seededBy: 'admin-sdk',
  });
  console.log(`Seeded superadmin ${uid}`);
} catch (error) {
  console.error('Failed to seed superadmin:', error.message);
  process.exit(1);
}
