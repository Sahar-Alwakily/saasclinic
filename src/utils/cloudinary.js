export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// jpeg/png/webp/heic بس (heic لصور الآيفون). gif وغيره مرفوض.
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'mif2', 'msf1', 'heif']);

/** نوع الصورة من أول بايتاتها الحقيقية، مو من الاسم/MIME. */
export function detectImageType(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
    && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 12
    && String.fromCharCode(...b.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'webp';
  if (b.length >= 12 && String.fromCharCode(...b.slice(4, 8)) === 'ftyp'
    && HEIC_BRANDS.has(String.fromCharCode(...b.slice(8, 12)).toLowerCase())) return 'heic';
  return null;
}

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

/** فحص البايتات فعلياً قبل الرفع؛ ملف متنكّر بصيغة صورة بينرفض. */
export async function validateImageBytes(file) {
  try {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    if (!detectImageType(head)) {
      return 'هالملف مو صورة بتنفع هون. اختار صورة jpg أو png أو webp.';
    }
  } catch {
    return 'ما قدرنا نقرأ الصورة، جرّب صورة ثانية.';
  }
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

/**
 * فحص السيرفر لبايتات الصورة قبل الرفع (لما الـAPI موجود والمستخدم داخل).
 * رفض صريح من السيرفر بيوقف الرفع؛ تعذّر الوصول ما بيكسّر الرفع الحالي
 * لأن فحص البايتات بالمتصفح + allowed_formats عند Cloudinary شغالين.
 */
async function serverValidateImage(file) {
  const apiBase = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  const user = auth.currentUser;
  if (!apiBase || !user) return;
  try {
    const token = await user.getIdToken();
    const res = await fetch(`${apiBase}/validateImageUpload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token}` },
      body: file,
    });
    if (res.status === 400 || res.status === 413) {
      throw new Error('هالملف مو صورة بتنفع هون. اختار صورة jpg أو png أو webp.');
    }
  } catch (err) {
    if (err?.message?.includes('مو صورة')) throw err;
    // شبكة/سيرفر نايم: كمّل بالفحص المحلي بدل كسر الرفع.
  }
}

export const uploadImageToCloudinary = async (file) => {
  if (!file) return null;

  const invalid = validateImageFile(file) || await validateImageBytes(file);
  if (invalid) throw new Error(invalid);
  await serverValidateImage(file);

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
    // unsigned preset: التقييد هون بالكود (نوع/بايتات/حجم قبل الرفع).
    // تقييد الـpreset نفسه (allowed formats + max size) بينعمل من لوحة Cloudinary.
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
