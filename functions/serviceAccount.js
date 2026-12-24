// حساب خدمة Firebase من متغيرات البيئة، بدون طباعة أي قيمة أبداً.
// الأولوية لـ FIREBASE_SERVICE_ACCOUNT_JSON (الملف كامل)، ولو ناقص/غير صالح
// منجمّعه من المتغيرات المنفصلة بنفس أسماء حقول ملف JSON (زي ما بتنلصق بـRender
// لما ينفك الملف لحقول منفصلة).
const SERVICE_ACCOUNT_FIELDS = [
  'type',
  'project_id',
  'private_key_id',
  'private_key',
  'client_email',
  'client_id',
  'auth_uri',
  'token_uri',
  'auth_provider_x509_cert_url',
  'client_x509_cert_url',
  'universe_domain',
];

function cleanValue(value) {
  if (typeof value !== 'string') return value;
  let v = value.trim();
  // لو انلصقت القيمة مع علامات تنصيص حواليها من ملف JSON.
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

function normalize(account) {
  if (!account || typeof account !== 'object') return null;
  const out = {};
  for (const field of SERVICE_ACCOUNT_FIELDS) {
    const value = cleanValue(account[field]);
    if (value) out[field] = value;
  }
  // لو انلصق المفتاح بأسطر \n حرفية (نسخ من بعض العارضات) منرجّعها أسطر حقيقية،
  // وإلا توقيع التوكن بيفشل واتصال قاعدة البيانات بيعلّق بإعادة المحاولة.
  if (typeof out.private_key === 'string') {
    out.private_key = out.private_key.replace(/\\n/g, '\n');
  }
  // الحقول اللي بدونها cert() ما بيشتغل أصلاً.
  if (!out.project_id || !out.private_key || !out.client_email) return null;
  if (!out.type) out.type = 'service_account';
  return out;
}

// بيرجع { account, source: 'json' | 'env' } أو null لو ما في حساب صالح.
export function serviceAccountFromEnv(env = process.env) {
  const json = env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json) {
    try {
      const account = normalize(JSON.parse(json));
      if (account) return { account, source: 'json' };
    } catch {
      // JSON غير صالح: منكمل للمتغيرات المنفصلة بدل ما يوقع السيرفر.
    }
  }
  const assembled = {};
  for (const field of SERVICE_ACCOUNT_FIELDS) {
    if (env[field]) assembled[field] = env[field];
  }
  const account = normalize(assembled);
  return account ? { account, source: 'env' } : null;
}
