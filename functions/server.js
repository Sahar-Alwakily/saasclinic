// سيرفر Render بديل عن Cloud Functions (بدون خطة Blaze).
// نفس دوال onCall/onRequest بتشتغل هون كما هي: الواجهة بتناديها بنفس بروتوكول
// httpsCallable لما VITE_API_BASE_URL يشاور على هالسيرفر.
// التشغيل: npm start  (Render: Root Directory = functions)
import crypto from 'node:crypto';
import express from 'express';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import * as fns from './index.js';
import { detectImageType, MAX_IMAGE_BYTES } from './imageType.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers for a JSON API (no HTML is served here).
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.set('Cross-Origin-Resource-Policy', 'same-site');
  return next();
});

// CORS: only Sahar's own origins by default (public site + owner system +
// local dev). CORS_ORIGINS (comma-separated) may override, but a bare '*'
// is ignored so a stray env value can never reopen the API to any origin.
const DEFAULT_ORIGINS = [
  'https://clinicai-68vu.onrender.com',
  'https://exmpleforclinicwebsitee.onrender.com',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];
const envOrigins = String(process.env.CORS_ORIGINS || '')
  .split(',').map((o) => o.trim()).filter((o) => o && o !== '*');
const allowedOrigins = envOrigins.length ? envOrigins : DEFAULT_ORIGINS;
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && allowedOrigins.includes(origin)) {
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
    return true;
  } catch (err) {
    console.error(`health/deep ${label} failed:`, err?.code || err?.message || err);
    return false;
  }
}
// Minimal: booleans only, no config sources or error detail. /health stays
// the plain liveness check Render uses.
app.get('/health/deep', async (req, res) => {
  const [auth, db] = await Promise.all([
    probe('auth', () => getAuth().listUsers(1)),
    probe('db', () => getDatabase().ref('meta/clinics').limitToFirst(1).get()),
  ]);
  res.json({ ok: auth && db, auth, db });
});

// حدود محاولات بالـIP لدوال التوكنات والحجز العام والتسجيل والمساعد.
// حدود واسعة حتى شبكة محل مشتركة (NAT) ما تنحظر من شغل عادي.
const rateBuckets = new Map();
function ipRateLimit(max, windowMs) {
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.path}:${req.ip || 'unknown'}`;
    const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= max) {
      return res.status(429).json({
        error: { status: 'RESOURCE_EXHAUSTED', message: 'محاولات كثيرة، جرّب بعد شوي' },
      });
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets) {
        if (!v.some((t) => now - t < windowMs)) rateBuckets.delete(k);
      }
    }
    return next();
  };
}
const TEN_MIN = 10 * 60 * 1000;
const ROUTE_LIMITS = {
  registerClinic: [10, 60 * 60 * 1000],
  createStaffUser: [20, 60 * 60 * 1000],
  getPublicBookingAvailability: [180, TEN_MIN],
  createPublicAppointment: [30, TEN_MIN],
  resolveManageToken: [60, TEN_MIN],
  manageAppointmentAction: [60, TEN_MIN],
  getWaitlistOffer: [60, TEN_MIN],
  acceptWaitlistOffer: [30, TEN_MIN],
  getWinbackOfferPreview: [60, TEN_MIN],
  acceptGroupOffer: [60, TEN_MIN],
  createPublicProductOrder: [30, TEN_MIN],
  geminiChat: [60, TEN_MIN],
  clinicChatAgent: [60, TEN_MIN],
  createSupportSession: [30, TEN_MIN],
  startSupportSession: [60, TEN_MIN],
  endSupportSession: [60, TEN_MIN],
  readWhatsAppOtp: [20, TEN_MIN],
  submitWhatsAppOtp: [20, TEN_MIN],
  prepareWhatsAppConnect: [20, TEN_MIN],
  completeWhatsAppOnboarding: [20, TEN_MIN],
};

// Signed Cloudinary uploads: the API secret stays on the server. Dormant
// until CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET
// are set on Render; until then the browser falls back to the unsigned
// preset, so uploads keep working. Only a signed-in clinic user (or
// super-admin) may get a signature.
app.post('/cloudinarySignature', ipRateLimit(60, TEN_MIN), async (req, res) => {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) {
    return res.status(501).json({ ok: false, error: 'رفع الصور الموقّع غير مفعّل بعد' });
  }
  const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول' });
  try {
    const decoded = await getAuth().verifyIdToken(token);
    const [metaSnap, adminSnap] = await Promise.all([
      getDatabase().ref(`meta/users/${decoded.uid}`).get(),
      getDatabase().ref(`meta/superAdmins/${decoded.uid}`).get(),
    ]);
    const clinicId = metaSnap.val()?.clinicId || '';
    if (!clinicId && !adminSnap?.exists()) {
      return res.status(403).json({ ok: false, error: 'لا صلاحية' });
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `waraf/${String(clinicId || 'admin').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80)}`;
    const allowedFormats = 'jpg,jpeg,png,webp,heic,heif';
    const toSign = `allowed_formats=${allowedFormats}&folder=${folder}&timestamp=${timestamp}`;
    const signature = crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
    return res.json({ ok: true, cloudName, apiKey, timestamp, folder, allowedFormats, signature });
  } catch (err) {
    console.error('cloudinarySignature failed:', err?.code || err?.message || err);
    return res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول' });
  }
});
// فحص بايتات الصورة بالسيرفر قبل رفعها لـCloudinary: jpeg/png/webp/heic
// من الـmagic bytes وحجم أقصى ٥ ميجا. للمستخدمين الداخلين بس.
app.post(
  '/validateImageUpload',
  ipRateLimit(60, TEN_MIN),
  express.raw({ type: 'application/octet-stream', limit: MAX_IMAGE_BYTES }),
  async (req, res) => {
    const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول' });
    try {
      const decoded = await getAuth().verifyIdToken(token);
      const [metaSnap, adminSnap] = await Promise.all([
        getDatabase().ref(`meta/users/${decoded.uid}`).get(),
        getDatabase().ref(`meta/superAdmins/${decoded.uid}`).get(),
      ]);
      if (!metaSnap.val()?.clinicId && !adminSnap?.exists()) {
        return res.status(403).json({ ok: false, error: 'لا صلاحية' });
      }
    } catch {
      return res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول' });
    }
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!body.length || body.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({ ok: false, error: 'الصورة كبيرة أو فاضية' });
    }
    const type = detectImageType(body.subarray(0, 16));
    if (!type) return res.status(400).json({ ok: false, error: 'هالملف مو صورة بتنفع هون' });
    return res.json({ ok: true, type });
  },
);
app.get('/', (req, res) => res.json({ ok: true, service: 'warafa-api' }));

// كل دالة مصدّرة من index.js بتنركب على مسار باسمها، زي Cloud Functions بالضبط.
// dispatchWaReminders مجدولة، بتشتغل بالمؤقّت تحت بدل مسار.
const NOT_ROUTES = new Set(['dispatchWaReminders', 'runDispatchWaReminders', 'default']);
for (const [name, handler] of Object.entries(fns)) {
  if (NOT_ROUTES.has(name) || typeof handler !== 'function') continue;
  const limit = ROUTE_LIMITS[name];
  if (limit) app.post(`/${name}`, ipRateLimit(limit[0], limit[1]), handler);
  else app.post(`/${name}`, handler);
}

// أخطاء حجم/صيغة الجسم بدون تسريب تفاصيل داخلية.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err?.type === 'entity.too.large' ? 413 : 400;
  return res.status(status).json({ ok: false, error: status === 413 ? 'الصورة كبيرة' : 'طلب غير صالح' });
});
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
