export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

/** بترجع رسالة عربية واضحة إذا الصورة ما بتنفع، أو null إذا تمام. */
export function validateImageFile(file) {
  if (!file) return 'اختار صورة أول';
  const type = String(file.type || '').toLowerCase();
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  const typeOk = type ? ALLOWED_IMAGE_TYPES.includes(type) : ALLOWED_EXTENSIONS.includes(ext);
  if (!typeOk) return 'هالملف مو صورة بتنفع هون. اختار صورة jpg أو png أو webp.';
  if (Number(file.size) > MAX_IMAGE_BYTES) return 'الصورة كبيرة، أكثر من ٥ ميجا. اختار صورة أصغر.';
  return null;
}

import { auth } from '../APIFirebase/firebase';

/** Ask the backend for a signed-upload signature; null = not configured. */
async function signedUploadParams() {
  const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  const user = auth.currentUser;
  if (!apiBase || !user) return null;
  try {
    const token = await user.getIdToken();
    const res = await fetch(`${apiBase}/cloudinarySignature`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{}',
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.ok && data.signature ? data : null;
  } catch {
    return null;
  }
}

export const uploadImageToCloudinary = async (file) => {
  if (!file) return null;

  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  const signed = await signedUploadParams();
  const cloudName = signed?.cloudName
    || String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

  if (!cloudName || (!signed && !uploadPreset)) {
    throw new Error('رفع الصور مو مفعّل بعد. جرّب بعدين أو كلّم الدعم.');
  }

  const formData = new FormData();
  formData.append('file', file);
  if (signed) {
    formData.append('api_key', signed.apiKey);
    formData.append('timestamp', String(signed.timestamp));
    formData.append('folder', signed.folder);
    formData.append('allowed_formats', signed.allowedFormats);
    formData.append('signature', signed.signature);
  } else {
    formData.append('upload_preset', uploadPreset);
  }

  let response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: 'POST', body: formData },
    );
  } catch {
    throw new Error('ما وصلت الصورة، شوف النت وجرّب مرة ثانية.');
  }

  if (!response.ok) {
    throw new Error('ما انرفعت الصورة. جرّب صورة أصغر أو صيغة jpg/png.');
  }

  const data = await response.json().catch(() => null);
  if (!data?.secure_url || !String(data.secure_url).startsWith('https://res.cloudinary.com/')) {
    throw new Error('ما انرفعت الصورة. جرّب مرة ثانية.');
  }
  return data.secure_url;
};
