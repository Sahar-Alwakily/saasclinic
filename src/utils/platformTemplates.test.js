import { describe, expect, it } from 'vitest';
import { resolvePublicTheme } from './platformTemplates';

describe('resolvePublicTheme', () => {
  it('بدون باقة الثيمات الشكل المحفوظ الأنيق ما بيطلع', () => {
    expect(resolvePublicTheme({ storeTheme: 'elegant', plan: 'starter' }, null, false))
      .toEqual({ templateId: 'beauty', renderer: 'beauty' });
    expect(resolvePublicTheme({ storeTheme: 'minimal', plan: 'starter' }, {}, false).renderer)
      .toBe('beauty');
  });

  it('مع باقة الثيمات الشكل المحفوظ بيطلع', () => {
    expect(resolvePublicTheme({ storeTheme: 'elegant', plan: 'pro' }, null, true))
      .toEqual({ templateId: 'elegant', renderer: 'elegant' });
  });

  it('قالب منصة أنيق ما بيمرق بدون الباقة ولا خارج خطته', () => {
    const templates = {
      gold: { id: 'gold', renderer: 'elegant', active: true, plans: ['pro'] },
      beauty: { id: 'beauty', renderer: 'beauty', active: true, plans: ['starter', 'pro'] },
    };
    expect(resolvePublicTheme({ storeTheme: 'gold', plan: 'starter' }, templates, false).renderer)
      .toBe('beauty');
    // حتى مع الباقة، قالب مو لخطة العيادة ما بينعرض
    expect(resolvePublicTheme({ storeTheme: 'gold', plan: 'starter' }, templates, true).renderer)
      .toBe('beauty');
    expect(resolvePublicTheme({ storeTheme: 'gold', plan: 'pro' }, templates, true))
      .toEqual({ templateId: 'gold', renderer: 'elegant' });
  });

  it('قالب موقوف ما بينعرض', () => {
    const templates = {
      gold: { id: 'gold', renderer: 'elegant', active: false, plans: ['pro'] },
      beauty: { id: 'beauty', renderer: 'beauty', active: true, plans: ['pro'] },
    };
    expect(resolvePublicTheme({ storeTheme: 'gold', plan: 'pro' }, templates, true).renderer)
      .toBe('beauty');
  });
});
