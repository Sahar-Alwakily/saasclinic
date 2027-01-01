import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, detectImageType, validateImageFile } from './cloudinary';

describe('validateImageFile', () => {
  it('صورة عادية بتمرّ', () => {
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(validateImageFile({ name: 'a.png', type: '', size: 1000 })).toBeNull();
  });

  it('ملف مو صورة بيرجع رسالة عربية واضحة', () => {
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 1000 }))
      .toMatch(/مو صورة/);
    expect(validateImageFile(null)).toMatch(/اختار صورة/);
  });

  it('صورة أكبر من ٥ ميجا بتتوقف قبل الرفع', () => {
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }))
      .toMatch(/كبيرة/);
  });
});

describe('detectImageType magic bytes', () => {
  it('بيتعرف على jpeg/png/webp/heic من البايتات', () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(detectImageType(new TextEncoder().encode('RIFFxxxxWEBP'))).toBe('webp');
    expect(detectImageType(new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypheic')]))).toBe('heic');
  });
  it('بيرفض gif وملف متنكّر', () => {
    expect(detectImageType(new TextEncoder().encode('GIF89a'))).toBeNull();
    expect(validateImageFile({ name: 'a.gif', type: 'image/gif', size: 10 })).toMatch(/مو صورة/);
    expect(validateImageFile({ name: 'a.heic', type: 'image/heic', size: 10 })).toBeNull();
  });
});
