import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

// App Check اختياري ومجاني (reCAPTCHA v3): بيشتغل بس لما ينحط مفتاح الموقع
// بمتغيرات الواجهة بعد تسجيله بكونسول Firebase. بدونه التسجيل بيضل شغال.
const appCheckSiteKey = String(import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY || '').trim();
if (appCheckSiteKey) {
  import('firebase/app-check')
    .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    })
    .catch(() => {});
}

export const auth = getAuth(app);
export const database = getDatabase(app);
// لما VITE_API_BASE_URL موجود، الدوال بتشتغل على سيرفر Render تبعنا (بدون Blaze)
// وبنفس بروتوكول httpsCallable. بدونه بترجع لـ Cloud Functions.
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
export const functions = getFunctions(app, apiBaseUrl || 'us-central1');

export default app;