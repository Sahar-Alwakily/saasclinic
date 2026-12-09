import { describe, expect, it } from 'vitest';
import {
  appointmentsTodayPhrase,
  formatShekel,
  formatTimelineTime,
  lapsedPatients,
  monthIncomeStats,
  newPatientStats,
  noShowStats,
  percentDelta,
  reviewAwaitingReply,
  todayAppointmentStats,
  tomorrowUnconfirmed,
  unrepliedReviews,
} from './dashboardHome';

const NOW = new Date(2026, 5, 15, 9, 0);

describe('percentDelta', () => {
  it('يخفي النسبة عندما الفترة السابقة صفر', () => {
    expect(percentDelta(4, 0)).toBeNull();
    expect(percentDelta(0, 0)).toBeNull();
  });

  it('يحسب الزيادة والنقصان', () => {
    expect(percentDelta(12, 10)).toBe(20);
    expect(percentDelta(8, 10)).toBe(-20);
    expect(percentDelta(10, 10)).toBe(0);
  });
});

describe('todayAppointmentStats', () => {
  it('يعد مواعيد اليوم غير الملغاة ويقارنها بنفس اليوم قبل أسبوع', () => {
    const stats = todayAppointmentStats([
      { date: '2026-06-15', status: 'confirmed' },
      { date: '2026-06-15', status: 'pending' },
      { date: '2026-06-15', status: 'cancelled' },
      { date: '2026-06-08', status: 'confirmed' },
      { date: '2026-06-08', status: 'confirmed' },
      { date: '2026-06-08', status: 'confirmed' },
      { date: '2026-06-08', status: 'confirmed' },
    ], NOW);
    expect(stats.count).toBe(2);
    expect(stats.delta).toBe(-50);
  });

  it('لا يختلق نسبة إذا ما في مواعيد قبل أسبوع', () => {
    const stats = todayAppointmentStats([{ date: '2026-06-15', status: 'pending' }], NOW);
    expect(stats.count).toBe(1);
    expect(stats.delta).toBeNull();
  });
});

describe('newPatientStats', () => {
  it('يعد من لهن تاريخ إنشاء ضمن نافذة المقارنة فقط', () => {
    const june = new Date(2026, 5, 10, 12).getTime();
    const may = new Date(2026, 4, 10, 12).getTime();
    const april = new Date(2026, 3, 10, 12).getTime();
    const stats = newPatientStats([
      { createdAt: june },
      { createdAt: june },
      { createdAt: may },
      { createdAt: april },
      { firstName: 'بلا تاريخ' },
    ], NOW);
    expect(stats.count).toBe(2);
    expect(stats.delta).toBe(100);
  });
});

describe('noShowStats', () => {
  it('يقارن غياب هذا الشهر بنفس أيام الشهر السابق', () => {
    const stats = noShowStats([
      { date: '2026-06-02', status: 'noshow' },
      { date: '2026-06-20', status: 'noshow' },
      { date: '2026-05-04', status: 'noshow' },
      { date: '2026-05-05', status: 'noshow' },
      { date: '2026-06-03', status: 'cancelled' },
    ], NOW);
    expect(stats.count).toBe(1);
    expect(stats.delta).toBe(-50);
  });
});

describe('monthIncomeStats', () => {
  it('يجمع الطلبات المدفوعة فقط ويخفي النسبة إذا الشهر السابق صفر', () => {
    const stats = monthIncomeStats([
      { total: 100, paymentStatus: 'paid', paidAt: new Date(2026, 5, 3).getTime(), status: 'delivered' },
      { total: 40, paymentStatus: 'unpaid', createdAt: new Date(2026, 5, 4).getTime(), status: 'pending' },
      { total: 15, paymentStatus: 'paid', paidAt: new Date(2026, 5, 5).getTime(), status: 'cancelled' },
      { total: 80, paymentStatus: 'paid', createdAt: new Date(2026, 4, 2).getTime(), status: 'delivered' },
    ], NOW);
    expect(stats.amount).toBe(100);
    expect(stats.delta).toBe(25);
  });

  it('لا يحسب طلباً بلا تاريخ', () => {
    const stats = monthIncomeStats([{ total: 50, paymentStatus: 'paid', status: 'delivered' }], NOW);
    expect(stats.amount).toBe(0);
    expect(stats.delta).toBeNull();
  });
});

describe('format helpers', () => {
  it('ينسّق الشيكل والعبارة والساعة', () => {
    expect(formatShekel(18400)).toBe('18,400 ₪');
    expect(appointmentsTodayPhrase(8)).toBe('عندك اليوم 8 مواعيد');
    expect(appointmentsTodayPhrase(0)).toBe('ما عندك مواعيد اليوم');
    expect(formatTimelineTime('09:00 ص')).toBe('09:00');
    expect(formatTimelineTime('2:30 م')).toBe('14:30');
  });
});

describe('attention sources', () => {
  it('يلتقط مواعيد الغد المعلّقة فقط', () => {
    const rows = tomorrowUnconfirmed([
      { date: '2026-06-16', status: 'pending' },
      { date: '2026-06-16', status: 'confirmed' },
      { date: '2026-06-15', status: 'pending' },
    ], NOW);
    expect(rows).toHaveLength(1);
  });

  it('يعد من آخر زيارة لهن أقدم من ٩٠ يوماً بلا حجز لاحق', () => {
    const customers = [
      { id: 'old', firstName: 'سارة', phone: '0599000111', sessions: [{ recordedAt: '2026-01-01T12:00:00' }] },
      { id: 'recent', firstName: 'ليان', phone: '0599000222', sessions: [{ recordedAt: '2026-06-01T12:00:00' }] },
      { id: 'booked', firstName: 'ريم', phone: '0599000333', sessions: [{ recordedAt: '2026-01-01T12:00:00' }] },
      { id: 'never', firstName: 'نور', phone: '0599000444', sessions: [] },
    ];
    const appointments = [
      { phoneNumber: '0599000333', date: '2026-06-20', status: 'pending', customerName: 'ريم' },
      { phoneNumber: '972599000111', date: '2026-02-01', status: 'attended', customerName: 'سارة' },
    ];
    const lapsed = lapsedPatients(customers, appointments, NOW);
    expect(lapsed.map((c) => c.id)).toEqual(['old']);
  });

  it('يعتبر التقييم بلا رد معلّقاً ويتجاهل المردود عليه', () => {
    expect(reviewAwaitingReply({ rating: 5, comment: 'حلو' })).toBe(true);
    expect(reviewAwaitingReply({ rating: 4, reply: 'شكراً' })).toBe(false);
    expect(reviewAwaitingReply({ rating: 3, repliedAt: 1 })).toBe(false);
    const rows = unrepliedReviews([
      { id: 'a', rating: 5, createdAt: 10 },
      { id: 'b', rating: 2, replyText: 'تم', createdAt: 20 },
      { id: 'c', rating: 4, createdAt: 30 },
    ]);
    expect(rows.map((r) => r.id)).toEqual(['c', 'a']);
  });
});
