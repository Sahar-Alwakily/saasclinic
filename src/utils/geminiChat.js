import { httpsCallable } from 'firebase/functions';
import { functions } from '../APIFirebase/firebase';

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

export async function askGemini({ briefText, history = [], question, pathname, clinicId }) {
  const fn = httpsCallable(functions, 'geminiChat');
  const res = await fn({
    clinicId: clinicId || '',
    briefText: String(briefText || ''),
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
  return { answer: data.answer || '', links: Array.isArray(data.links) ? data.links : [] };
}