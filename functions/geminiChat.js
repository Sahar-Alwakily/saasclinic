import { getDatabase } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { GoogleGenerativeAI } from '@google/generative-ai';

const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash',
];

const SYSTEM = `You are a clinic assistant. Answer based on the clinic snapshot. Be concise and helpful. If you need a link, output LINK:/path|label.`;

function extractText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((p) => p.text || '').join('').trim();
}

export function parseGeminiReply(raw) {
  const lines = String(raw || '').split('\n');
  const links = [];
  const keep = [];
  lines.forEach((line) => {
    const m = line.trim().match(/^LINK:\s*(\/[^\s|]+)\s*\|\s*(.+)$/i);
    if (m) {
      links.push({ path: m[1], label: m[2].trim() });
      return;
    }
    keep.push(line);
  });
  return { answer: keep.join('\n').trim(), links };
}

export const geminiChat = onCall(async (request) => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'يلزم تسجيل الدخول');

  const uid = request.auth.uid;
  const db = getDatabase();
  const userSnap = await db.ref(`meta/users/${uid}`).get();
  const userMeta = userSnap.val() || {};
  const userClinic = userMeta.clinicId || null;

  const requestedClinicId = String(request.data?.clinicId || '').trim();
  if (requestedClinicId && userClinic && requestedClinicId !== userClinic) {
    // super admin override
    const superSnap = await db.ref(`meta/superAdmins/${uid}`).get();
    if (!superSnap.exists()) throw new HttpsError('permission-denied', 'لا صلاحية على هذه العيادة');
  }

  const briefText = String(request.data?.briefText || '').slice(0, 12000);
  const question = String(request.data?.question || '').trim().slice(0, 2000);
  const pathname = String(request.data?.pathname || '').slice(0, 200);
  const history = Array.isArray(request.data?.history) ? request.data.history.slice(-12) : [];

  if (!question) throw new HttpsError('invalid-argument', 'اكتب رسالة أولاً');

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return { ok: false, code: 'CONFIG', error: 'GEMINI_API_KEY is not configured.' };

  const talk = history
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .filter((m) => !m.system)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || '').slice(0, 500) }],
    }))
    .filter((m) => m.parts[0].text.length > 0);

  const contents = [
    { role: 'user', parts: [{ text: `سياق العيادة:\n${briefText}` }] },
    { role: 'model', parts: [{ text: 'فهمت. سأجيب بناءً على السياق.' }] },
    ...talk,
    { role: 'user', parts: [{ text: `الصفحة: ${pathname}\n\nالسؤال: ${question}` }] },
  ];

  const genAI = new GoogleGenerativeAI(apiKey);
  let last = 'فشل الطلب';
  let capacity = false;

  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const m = genAI.getGenerativeModel({
          model,
          systemInstruction: SYSTEM,
        });
        const result = await m.generateContent({
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 700 },
        });
        const text = (extractText(result?.response) || result?.response?.text?.() || '').trim();
        if (!text) {
          last = 'رد فارغ';
          break;
        }
        const parsed = parseGeminiReply(text);
        return { ok: true, answer: parsed.answer, links: parsed.links };
      } catch (err) {
        last = err?.message || 'HTTP error';
        const status = err?.status || 0;
        const missing = status === 404 || /not found|NOT_FOUND/i.test(last);
        const cap = status === 429 || status === 503 || /high demand|overloaded|unavailable|RESOURCE_EXHAUSTED|quota/i.test(last);
        if (missing) break;
        if (cap) {
          capacity = true;
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
        break;
      }
    }
  }

  return {
    ok: false,
    code: capacity ? 'RATE' : 'API',
    error: capacity ? 'CAPACITY' : last,
    detail: last,
  };
});