import { describe, expect, it } from 'vitest';
import { presentServiceCategories } from './clinicCare';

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
