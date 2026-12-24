import { push, ref, set } from 'firebase/database';
import { auth, database } from '../APIFirebase/firebase';

export const SITE_REQUEST_TYPES = [
  { id: 'website_design', label: 'شكل الموقع' },
  { id: 'website_products', label: 'منتجات بالموقع' },
  { id: 'website_blog', label: 'مقالات الموقع' },
  { id: 'website_custom', label: 'تعديل خاص عالموقع' },
];

export const REQUEST_TYPES = [
  ...SITE_REQUEST_TYPES,
  { id: 'feature', label: 'إضافة جديدة' },
  { id: 'staff_branch', label: 'موظفين أو فروع زيادة' },
  { id: 'subscription_upgrade', label: 'باقة أكبر' },
  { id: 'support', label: 'مشكلة بالموقع' },
  { id: 'other', label: 'شي ثاني' },
];

export const REQUEST_STATUS = {
  new: 'جديد',
  review: 'عم يراجعوه',
  progress: 'عم يشتغلوا عليه',
  waiting: 'ناطرين ردك',
  completed: 'خلص',
  rejected: 'انرفض',
};

export function typeLabel(id) {
  return REQUEST_TYPES.find((t) => t.id === id)?.label || id;
}

export function isSiteRequest(type) {
  return String(type || '').startsWith('website_');
}

export async function submitSupportRequest({
  clinicId,
  clinicName,
  type,
  description,
  priority = 'normal',
  details,
  source = 'console',
}) {
  const text = String(description || '').trim();
  if (!clinicId || !text) throw new Error('missing');
  const payload = {
    clinicId,
    clinicName: clinicName || '',
    requesterUid: auth.currentUser?.uid || '',
    type,
    description: text,
    priority,
    status: 'new',
    source,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  if (details && typeof details === 'object' && Object.keys(details).length) {
    payload.details = details;
  }
  const row = push(ref(database, `clinics/${clinicId}/supportRequests`));
  await set(row, payload);
  await set(ref(database, `platform/requests/${row.key}`), payload);
  return row.key;
}
