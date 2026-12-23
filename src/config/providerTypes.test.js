import { describe, expect, it } from 'vitest';
import {
  PROVIDER_TYPES, activeProviderTypes, providerHasFeature, resolveProviderType, serviceCategoriesFor,
} from './providerTypes';

describe('providerTypes', () => {
  it('old clinics without a type stay aesthetic clinic with everything on', () => {
    expect(resolveProviderType(null).id).toBe('aesthetic-clinic');
    expect(providerHasFeature({}, 'treatments')).toBe(true);
    expect(providerHasFeature({ providerType: 'unknown' }, 'health')).toBe(true);
  });

  it('salon gets no treatment tracking and no health tab', () => {
    const salon = { providerType: 'salon' };
    expect(providerHasFeature(salon, 'treatments')).toBe(false);
    expect(providerHasFeature(salon, 'health')).toBe(false);
    expect(providerHasFeature(salon, 'products')).toBe(true);
    expect(serviceCategoriesFor(salon).map((c) => c.name)).toContain('شعر');
  });

  it('products are on for every type, including dental and medical', () => {
    for (const type of PROVIDER_TYPES) {
      expect(providerHasFeature({ providerType: type.id }, 'products')).toBe(true);
    }
  });

  it('health & beauty types are exactly the ten Sahar approved', () => {
    expect(activeProviderTypes().map((t) => t.name)).toEqual([
      'عيادة تجميل', 'عيادة عناية بالبشرة والليزر', 'عيادة أسنان',
      'عيادة طبية / أطباء', 'مختبر وفحوصات', 'صيدلية', 'صالون',
      'حمام وساونا', 'رياضة ولياقة', 'استوديو تصوير',
    ]);
  });

  it('bath & sauna gets no treatment tracking and no health tab, but products', () => {
    const spa = { providerType: 'spa' };
    expect(providerHasFeature(spa, 'treatments')).toBe(false);
    expect(providerHasFeature(spa, 'health')).toBe(false);
    expect(providerHasFeature(spa, 'products')).toBe(true);
  });

  it('only health & beauty types are active for registration', () => {
    const types = activeProviderTypes();
    expect(types.length).toBeGreaterThan(5);
    expect(types.every((t) => t.group === 'health-beauty')).toBe(true);
  });
});
