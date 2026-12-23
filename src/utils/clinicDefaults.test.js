import { describe, expect, it } from 'vitest';
import {
  createDefaultBranch, createDefaultSchedule, ownerSpecialistFields,
} from '../../functions/shared/clinicDefaults.js';

describe('clinic defaults', () => {
  it('الفرع الرئيسي بياخد تلفون التسجيل واتساباً كمان', () => {
    expect(createDefaultBranch({ phone: '0501234567', now: 99 })).toEqual({
      name: 'الفرع الرئيسي',
      phone: '0501234567',
      address: '',
      whatsapp: '0501234567',
      hours: '',
      isDefault: true,
      createdAt: 99,
    });
  });

  it('الدوام الأحد–الخميس 9–5 والجمعة والسبت عطلة', () => {
    const schedule = createDefaultSchedule();
    for (let day = 0; day <= 4; day += 1) {
      expect(schedule[`day_${day}`]).toEqual({ active: true, start: 9, end: 17 });
    }
    expect(schedule.day_5.active).toBe(false);
    expect(schedule.day_6.active).toBe(false);
    expect(schedule.holidays).toBe('');
  });

  it('صاحبة العيادة مختصة بكل الأنواع وعلى الفرع الرئيسي', () => {
    expect(ownerSpecialistFields('b1')).toEqual({ category: 'all', branch: 'b1', isSpecialist: true });
  });
});
