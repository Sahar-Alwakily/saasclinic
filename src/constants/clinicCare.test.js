import { describe, expect, it } from 'vitest';
import { cleanLabel, presentServiceCategories, sectionLabel } from './clinicCare';

describe('presentServiceCategories', () => {
  it('shows only categories present in actual services, without general', () => {
    const services = [
      { category: 'general' },
      { category: 'beauty' },
      { category: 'beauty' },
      { category: 'all' },
    ];
    expect(presentServiceCategories(services, [{ id: 'beauty', name: 'تجميل أسنان' }]))
      .toEqual([{ id: 'beauty', name: 'تجميل أسنان' }]);
  });

  it('returns empty when there are no services or only general ones', () => {
    expect(presentServiceCategories([])).toEqual([]);
    expect(presentServiceCategories([{ category: 'general' }])).toEqual([]);
  });

  it('keeps owner-written sections as written', () => {
    expect(presentServiceCategories([{ category: 'أسنان' }, { category: 'زراعة' }]))
      .toEqual([{ id: 'أسنان', name: 'أسنان' }, { id: 'زراعة', name: 'زراعة' }]);
  });

  it('keeps unknown categories with their own name', () => {
    expect(presentServiceCategories([{ category: 'checkup' }]))
      .toEqual([{ id: 'checkup', name: 'checkup' }]);
  });
});

describe('cleanLabel', () => {
  it('keeps spaces between words in multi-word names', () => {
    expect(cleanLabel('تنظيف بشرة عميق')).toBe('تنظيف بشرة عميق');
    expect(cleanLabel('  تجميل   أسنان  ')).toBe('تجميل أسنان');
  });

  it('turns pasted non-breaking spaces into normal spaces instead of dropping them', () => {
    expect(cleanLabel('قص\u00A0شعر')).toBe('قص شعر');
    expect(cleanLabel('قص\u200B شعر')).toBe('قص شعر');
  });

  it('keeps multi-word section labels readable', () => {
    expect(sectionLabel('عناية بالبشرة')).toBe('عناية بالبشرة');
    expect(presentServiceCategories([{ category: 'عناية\u00A0بالبشرة' }, { category: 'عناية بالبشرة' }]))
      .toEqual([{ id: 'عناية بالبشرة', name: 'عناية بالبشرة' }]);
  });
});
