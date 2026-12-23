export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

/** بترجع رسالة عربية واضحة إذا الصورة ما بتنفع، أو null إذا تمام. */
export function validateImageFile(file) {
  if (!file) return 'اختاري صورة أول';
  const type = String(file.type || '').toLowerCase();
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  const typeOk = type ? ALLOWED_IMAGE_TYPES.includes(type) : ALLOWED_EXTENSIONS.includes(ext);
  if (!typeOk) return 'هالملف مو صورة بتنفع هون. اختاري صورة jpg أو png أو webp.';
  if (Number(file.size) > MAX_IMAGE_BYTES) return 'الصورة كبيرة، أكثر من ٥ ميجا. اختاري صورة أصغر.';
  return null;
}

export const uploadImageToCloudinary = async (file) => {
  if (!file) return null;

  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

  if (!cloudName || !uploadPreset) {
    throw new Error('رفع الصور مو مفعّل بعد. جرّبي بعدين أو كلمي الدعم.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  let response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: 'POST', body: formData },
    );
  } catch {
    throw new Error('ما وصلت الصورة، شوفي النت وجرّبي مرة ثانية.');
  }

  if (!response.ok) {
    throw new Error('ما انرفعت الصورة. جرّبي صورة أصغر أو صيغة jpg/png.');
  }

  const data = await response.json().catch(() => null);
  if (!data?.secure_url) throw new Error('ما انرفعت الصورة. جرّبي مرة ثانية.');
  return data.secure_url;
};
