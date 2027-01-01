import { httpsCallable } from 'firebase/functions';

import { functions } from '../APIFirebase/firebase';

export function parseGeminiReply(raw) {
  const lines = String(raw || '').split('\n');
  const links = [];
  const keep = [];
  lines.forEach((line) => {
    const m = line.trim().match(/^LINK:\s*(\/[^\s|]+)\s*\|\s*(.+)$/i);
    if (m) {
      const path = m[1].split(/[?#]/)[0];
      if (ALLOWED_LINK_PATHS.has(path)) links.push({ path, label: m[2].trim().slice(0, 60) });
      return;
    }
    keep.push(line);
  });
  return { answer: keep.join('\n').trim(), links };
}

const ALLOWED_LINK_PATHS = new Set([
  '/', '/dashboard', '/appointments', '/appointments/schedule', '/appointments/attendance',
  '/appointments/gaps', '/appointments/reminders', '/appointments/waitlist',
  '/customers', '/services', '/products', '/branches', '/staff', '/team',
  '/marketing', '/winback', '/website', '/website/editor', '/stories',
  '/reports', '/billing', '/settings', '/assistant', '/support', '/orders',
]);

// الملخص بينبنى بالسيرفر من بيانات المحل؛ المتصفح ما بيبعت briefText.
export async function askGemini({ history = [], question, pathname, clinicId }) {
  const fn = httpsCallable(functions, 'geminiChat');
  const res = await fn({
    clinicId: clinicId || '',
    history,
    question: String(question || ''),
    pathname: String(pathname || ''),
  });
  const data = res?.data || {};
  if (!data.ok) {
    const err = new Error(data.detail || data.error || 'API');
    err.code = data.code || (data.error === 'CAPACITY' ? 'RATE' : 'API');
    err.detail = data.detail || data.error || '';
    throw err;
  }
  const links = (Array.isArray(data.links) ? data.links : [])
    .filter((l) => l && ALLOWED_LINK_PATHS.has(String(l.path || '').split(/[?#]/)[0]))
    .map((l) => ({ path: String(l.path).split(/[?#]/)[0], label: String(l.label || '').slice(0, 60) }));
  return { answer: data.answer || '', links };
}