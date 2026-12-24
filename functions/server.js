// سيرفر Render بديل عن Cloud Functions (بدون خطة Blaze).
// نفس دوال onCall/onRequest بتشتغل هون كما هي: الواجهة بتناديها بنفس بروتوكول
// httpsCallable لما VITE_API_BASE_URL يشاور على هالسيرفر.
// التشغيل: npm start  (Render: Root Directory = functions)
import express from 'express';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import * as fns from './index.js';
import { serviceAccountFromEnv } from './serviceAccount.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// CORS: الواجهة على دومين ثاني (Render static). CORS_ORIGINS قائمة مفصولة بفواصل،
// وبدونها منسمح لأي أصل لأن كل دالة بتحقق من تسجيل الدخول/الصلاحية بنفسها.
const allowedOrigins = String(process.env.CORS_ORIGINS || '')
  .split(',').map((o) => o.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && (!allowedOrigins.length || allowedOrigins.includes(origin))) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') return res.status(204).send('');
  return next();
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

app.get('/health', (req, res) => res.json({ ok: true }));

// فحص عميق بدون أسرار وبدون إنشاء حساب: هل مفتاح حساب الخدمة شغال فعلاً
// مع Auth وقاعدة البيانات؟ كل فحص بمهلة حتى التعليق يبين timeout بدل ما يعلّق الطلب.
async function probe(label, run, ms = 10000) {
  try {
    await Promise.race([
      Promise.resolve().then(run),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms).unref()),
    ]);
    return 'ok';
  } catch (err) {
    return `error:${err?.code || err?.message || 'unknown'}`;
  }
}
app.get('/health/deep', async (req, res) => {
  const [auth, db] = await Promise.all([
    probe('auth', () => getAuth().listUsers(1)),
    probe('db', () => getDatabase().ref('meta/clinics').limitToFirst(1).get()),
  ]);
  const resolved = serviceAccountFromEnv();
  res.json({
    ok: auth === 'ok' && db === 'ok',
    // true لو الحساب موجود JSON كامل أو مجمّع من المتغيرات المنفصلة.
    serviceAccountEnv: Boolean(resolved),
    serviceAccountSource: resolved?.source || null,
    databaseUrlEnv: Boolean(process.env.FIREBASE_DATABASE_URL),
    auth,
    db,
  });
});
app.get('/', (req, res) => res.json({ ok: true, service: 'warafa-api' }));

// حد بسيط للتسجيل العام حتى ما ينعمل حسابات بالجملة من نفس العنوان.
const registerHits = new Map();
function registerRateLimit(req, res, next) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const hits = (registerHits.get(req.ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= 10) {
    return res.status(429).json({
      error: { status: 'RESOURCE_EXHAUSTED', message: 'محاولات كثيرة، جرّبي بعد شوي' },
    });
  }
  hits.push(now);
  registerHits.set(req.ip, hits);
  return next();
}

// كل دالة مصدّرة من index.js بتنركب على مسار باسمها، زي Cloud Functions بالضبط.
// dispatchWaReminders مجدولة، بتشتغل بالمؤقّت تحت بدل مسار.
const NOT_ROUTES = new Set(['dispatchWaReminders', 'runDispatchWaReminders', 'default']);
for (const [name, handler] of Object.entries(fns)) {
  if (NOT_ROUTES.has(name) || typeof handler !== 'function') continue;
  if (name === 'registerClinic') app.post(`/${name}`, registerRateLimit, handler);
  else app.post(`/${name}`, handler);
}

app.use((req, res) => res.status(404).json({
  error: { status: 'NOT_FOUND', message: 'غير موجود' },
}));

// تذكيرات واتساب كل 15 دقيقة، بديل onSchedule. بتتوقف بـ DISABLE_REMINDER_TIMER=1
// (مفيد لو صار في أكثر من نسخة سيرفر شغالة بنفس الوقت).
if (process.env.DISABLE_REMINDER_TIMER !== '1') {
  setInterval(() => {
    fns.runDispatchWaReminders().catch((err) => {
      console.error('dispatchWaReminders failed:', err?.message || err);
    });
  }, 15 * 60 * 1000).unref();
}

const port = Number(process.env.PORT || 8080);
app.listen(port, () => console.log(`warafa-api listening on ${port}`));
