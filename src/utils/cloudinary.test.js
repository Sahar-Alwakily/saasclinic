import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, validateImageFile } from './cloudinary';

describe('validateImageFile', () => {
  it('صورة عادية بتمرّ', () => {
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(validateImageFile({ name: 'a.png', type: '', size: 1000 })).toBeNull();
  });

  it('ملف مو صورة بيرجع رسالة عربية واضحة', () => {
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 1000 }))
      .toMatch(/مو صورة/);
    expect(validateImageFile(null)).toMatch(/اختاري صورة/);
  });

  it('صورة أكبر من ٥ ميجا بتتوقف قبل الرفع', () => {
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }))
      .toMatch(/كبيرة/);
  });
});
