import { describe, expect, it } from 'vitest';
import { buildMessage, firstOpenSlots, normalizePhone, waDigits } from './winback';
import {
  calcDiscount,
  evaluateWinbackDiscount,
  leafPatch,
  phoneVariants,
  validateOfferForApprove,
  validateProductOrderInput,
} from '../../functions/shared/winbackCore.js';

const offer = {
  id: 'off1',
  title: 'رجوع الشتا',
  discountType: 'percent',
  value: 20,
  expiresAt: '2099-12-31',
  serviceId: 'svc1',
  adminApproved: true,
};
const campaign = { id: 'camp1', status: 'active', offerId: 'off1', targetIds: ['501234567'] };
const services = [{ id: 'svc1', title: 'ليزر وجه', price: 200 }];

describe('waDigits / normalizePhone', () => {
  it('normalizes local, international and 00-prefixed numbers', () => {
    expect(waDigits('050-123-4567')).toBe('972501234567');
    expect(waDigits('+972 50 123 4567')).toBe('972501234567');
    expect(waDigits('00972501234567')).toBe('972501234567');
    expect(waDigits('9720501234567')).toBe('972501234567');
    expect(waDigits('501234567')).toBe('972501234567');
    expect(waDigits('+970501234567')).toBe('970501234567');
  });
  it('rejects short junk', () => {
    expect(waDigits('123')).toBe('');
    expect(waDigits('050123')).toBe('');
    expect(waDigits('')).toBe('');
  });
  it('phone key and variants cover stored formats', () => {
    expect(normalizePhone('00972501234567')).toBe('501234567');
    expect(phoneVariants('0501234567')).toEqual(
      expect.arrayContaining(['501234567', '972501234567', '+972501234567', '0501234567']),
    );
  });
});

describe('buildMessage', () => {
  it('carries offer, real service, formatted slots and one ?wb= link, no fake code', () => {
    const body = buildMessage({
      clinicName: 'عيادة وَرَفَ',
      clinicId: 'clinic1',
      campaignId: 'camp1',
      journey: { firstName: 'سارة', lastService: 'ليزر وجه', lastServiceId: 'svc1' },
      offer,
      services,
      slots: [{ date: '2026-12-24', time: '10:00 ص' }],
    });
    expect(body).toContain('رجوع الشتا');
    expect(body).toContain('خصم 20%');
    expect(body).toContain('ليزر وجه');
    expect(body).toContain('2099-12-31');
    expect(body).toContain('الخميس 24/12 الساعة 10:00 ص');
    expect(body.match(/\?wb=/g)).toHaveLength(1);
    expect(body).toContain('/book/clinic1?wb=camp1');
    expect(body).not.toContain('كود');
  });
});

describe('firstOpenSlots', () => {
  const schedules = {
    main_spec1: Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [`day_${i}`, { active: true, start: 9, end: 12 }]),
    ),
  };
  it('skips occupied slots', () => {
    const now = new Date('2026-12-23T12:00:00');
    const open = firstOpenSlots(schedules, 1, null, now);
    expect(open).toHaveLength(1);
    const taken = new Set([`main__spec1__${open[0].date}__${open[0].time}`]);
    const next = firstOpenSlots(schedules, 1, taken, now);
    expect(next[0].time).not.toBe(open[0].time);
  });
});

describe('discount evaluation', () => {
  it('applies percent to the DB base price for a target phone', () => {
    const r = evaluateWinbackDiscount({
      campaign, offer, serviceId: 'svc1', service: services[0], phone: '0501234567',
    });
    expect(r.eligible).toBe(true);
    expect(r).toMatchObject({ basePrice: 200, discountAmount: 40, finalPrice: 160 });
  });
  it('caps amount discounts at the base price', () => {
    expect(calcDiscount(80, { discountType: 'amount', value: 500 }))
      .toEqual({ basePrice: 80, discountAmount: 80, finalPrice: 0 });
    expect(calcDiscount(100, { discountType: 'percent', value: 150 }).discountAmount).toBe(100);
  });
  it('rejects non-target, wrong service, inactive campaign and expired offer', () => {
    const base = { campaign, offer, serviceId: 'svc1', service: services[0], phone: '0501234567' };
    expect(evaluateWinbackDiscount({ ...base, phone: '0509999999' }).reason).toBe('not_target');
    expect(evaluateWinbackDiscount({ ...base, serviceId: 'other' }).reason).toBe('service_mismatch');
    expect(evaluateWinbackDiscount({ ...base, campaign: { ...campaign, status: 'paused' } }).reason)
      .toBe('campaign_not_active');
    expect(evaluateWinbackDiscount({ ...base, offer: { ...offer, expiresAt: '2020-01-01' } }).reason)
      .toBe('offer_invalid_or_expired');
    expect(evaluateWinbackDiscount({ ...base, offer: { ...offer, adminApproved: false } }).reason)
      .toBe('not_approved');
  });
  it('expiry is end-of-day', () => {
    const r = evaluateWinbackDiscount({
      campaign,
      offer: { ...offer, expiresAt: '2026-12-23' },
      serviceId: 'svc1',
      service: services[0],
      phone: '0501234567',
      now: new Date('2026-12-23T20:00:00').getTime(),
    });
    expect(r.eligible).toBe(true);
  });
});

describe('approve validation + leaf patch', () => {
  it('validates percent, amount and expiry', () => {
    expect(validateOfferForApprove({ discountType: 'percent', value: 0 })).toBeTruthy();
    expect(validateOfferForApprove({ discountType: 'percent', value: 101 })).toBeTruthy();
    expect(validateOfferForApprove({ discountType: 'percent', value: 20 })).toBeNull();
    expect(validateOfferForApprove({ discountType: 'amount', value: 0 })).toBeTruthy();
    expect(validateOfferForApprove({ discountType: 'amount', value: 50, expiresAt: '2020-01-01' })).toBeTruthy();
  });
  it('leafPatch writes fields, never the parent node', () => {
    expect(leafPatch('meta/clinics/c1', { bookingCount: 3, lastActivityAt: 9 }))
      .toEqual({ 'meta/clinics/c1/bookingCount': 3, 'meta/clinics/c1/lastActivityAt': 9 });
  });
});

describe('product order input', () => {
  it('bounds items/qty and merges duplicates', () => {
    const { value, error } = validateProductOrderInput({
      clinicId: 'clinic1',
      customer: { name: 'سارة', phone: '0501234567', address: 'رهط' },
      items: [{ id: 'p1', qty: 2 }, { id: 'p1', qty: 1 }],
      idempotencyKey: 'key-12345678',
    });
    expect(error).toBeUndefined();
    expect(value.items).toEqual([{ id: 'p1', qty: 3 }]);
  });
  it('rejects bad qty and missing key', () => {
    const base = {
      clinicId: 'clinic1',
      customer: { name: 'سارة', phone: '0501234567', address: 'رهط' },
      idempotencyKey: 'key-12345678',
    };
    expect(validateProductOrderInput({ ...base, items: [{ id: 'p1', qty: 0 }] }).error).toBeTruthy();
    expect(validateProductOrderInput({ ...base, items: [{ id: 'p1', qty: 99 }] }).error).toBeTruthy();
    expect(validateProductOrderInput({ ...base, items: [{ id: 'p1', qty: 1 }], idempotencyKey: '' }).error).toBeTruthy();
  });
});
