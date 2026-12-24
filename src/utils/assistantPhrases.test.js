import { describe, expect, it } from 'vitest';
import { planConsoleCommand } from './consoleCommands';
import { ASSISTANT_COVERAGE, SECTION_WORDS, HOWTO } from './assistantPhrases';

// تغطية صياغات المساعدة الذكية: كل قسم، كل «كيف»، ولهجات وغلطات وكلمات وحدة.
const brief = {
  people: [
    { id: 'c1', name: 'سحر حداد', phone: '0535216847', sessions: [{ title: 'ليزر', date: '2026-10-01' }] },
    { id: 'c2', name: 'ليلى نور', phone: '0521234567', sessions: [] },
  ],
  health: { curr: { total: 19, attendRate: 80, attended: 16, noshow: 4, cancelled: 3, confirmed: 10, pending: 2 }, prev: { total: 15 }, deltas: { book: 27 } },
  todayBookings: { total: 2, pending: 1, date: '2026-12-24' },
  tomorrowBookings: { total: 3, pending: 0, date: '2026-12-25' },
  orders: [{ id: 'o1', name: 'ليلى', total: 100, status: 'pending' }],
  branchRows: [{ id: 'b1', name: 'رهط', address: 'شارع 1' }],
  serviceRows: [
    { id: 's1', title: 'ليزر', price: 300, category: 'ليزر' },
    { id: 's2', title: 'فيتامينات', price: 150, category: 'فيتامينات' },
  ],
  catalog: [{ id: 'p1', title: 'واقي شمس', price: 90 }],
  staffRows: [{ id: 'u1', name: 'أميرة' }],
  offerRows: [{ id: 'f1', title: 'خصم 20' }],
  storyRows: [{ id: 'st1', title: 'عرض اليوم' }],
  waitlistRows: [{ id: 'w1', name: 'نورا', service: 'ليزر' }],
  upcoming: [
    { weekday: 4, label: 'الخميس', date: '2026-12-24', total: 2, pending: 1, cancelled: 0 },
    { weekday: 0, label: 'الأحد', date: '2026-12-27', total: 1, pending: 1, cancelled: 0 },
  ],
  counts: { winback: 7, customers: 40, today: 3, tomorrow: 2, pending: 1, waitlist: 4, gaps: 2, services: 9, serviceSections: 3, products: 5, orders: 6, ordersPending: 2, offers: 3, stories: 1, staff: 4, branches: 2, posts: 2, sessions: 30, followups: 5, attendedMonth: 20, noshowMonth: 3, noshowToday: 1, monthBookings: 50, cancelledMonth: 3, failedMessages: 1 },
  openAppointments: [{ id: 'a1', date: '2026-12-24', time: '10:00', name: 'سحر حداد', status: 'pending', service: 'ليزر' }],
  setup: { doneCount: 4, total: 6, steps: [{ id: 'whatsapp', label: 'اربط واتساب', done: false, to: '/settings?tab=whatsapp' }] },
  published: false,
  site: { url: 'https://x/book/1', checks: [{ ok: false, label: 'وصف' }] },
  alerts: [],
  tasks: { pending: [{}], gaps: [{ time: '11:00' }, { time: '13:00' }], followups: [], failed: [{}], noshowToday: [] },
  occupancy: { sample: 10, peakDay: { name: 'الخميس' }, peakHour: { label: '10' }, quietDay: { name: 'السبت' }, services: [{ name: 'ليزر', count: 9 }] },
  planId: 'trial',
};

describe('assistant phrases coverage', () => {
  it('dictionary is exhaustive', () => {
    expect(ASSISTANT_COVERAGE.sections).toBeGreaterThanOrEqual(28);
    expect(ASSISTANT_COVERAGE.sectionPhrases).toBeGreaterThan(380);
    expect(ASSISTANT_COVERAGE.howto).toBeGreaterThanOrEqual(34);
    expect(ASSISTANT_COVERAGE.howtoPhrases).toBeGreaterThan(180);
  });

  it('every section word is understood (bare fragment)', () => {
    const missed = [];
    Object.values(SECTION_WORDS).flat().forEach((word) => {
      if (!planConsoleCommand(brief, word)) missed.push(word);
    });
    expect(missed).toEqual([]);
  });

  it('every how-to phrase is understood with كيف', () => {
    const missed = [];
    HOWTO.forEach((h) => h.keys.forEach((key) => {
      if (!planConsoleCommand(brief, `كيف ${key}؟`)) missed.push(key);
    }));
    expect(missed).toEqual([]);
  });

  it('plain speech, dialects, typos and fragments', () => {
    const cases = [
      ['وين بشوف الزباين اللي غابوا وكم واحد', '/winback', '7'],
      ['افتح لي الزباين', '/customers', '40'],
      ['الزباين', '/customers', null],
      ['عروضات', '/marketing', null],
      ['ستوري', '/stories', null],
      ['كم خدمة عندي', null, '9 خدمة'],
      ['قديش عندي منتجات', null, '5 منتج'],
      ['وديني عالستوري', '/stories', null],
      ['فرجيني الطلبيات', '/orders', null],
      ['شو عندي خدمات', null, 'ليزر'],
      ['اسماء الخدمات', null, 'فيتامينات'],
      ['كيف أعمل عرض', '/marketing', null],
      ['ازاي انشر ستوري', '/stories', null],
      ['شلون أربط واتساب', '/settings?tab=whatsapp', null],
      ['شو الوضع', '/dashboard', 'اليوم 3'],
      ['مين جاي اليوم', null, 'سحر حداد'],
      ['أقرب موعد', null, '10:00'],
      ['كم دخلت', null, '100'],
      ['ناطرين تأكيد كم', '/appointments', '1 موعد'],
      ['كم لغوا هالشهر', null, '3'],
      ['نسبة الحضور', null, '80%'],
      ['حجوزات هالشهر', null, '19 حجز'],
      ['أرخص خدمة', null, 'فيتامينات'],
      ['كم سعر الليزر', null, '300'],
      ['موقعي منشور؟', null, 'مخفي'],
      ['الواتساب مربوط؟', null, 'مو مربوط'],
      ['شو بتقدر تعملي', null, 'مين جاي اليوم'],
      ['مرحبا', null, 'أهلين'],
      ['شكرا', null, 'العفو'],
      ['زبايننن غابوا كم', null, '7'],
      ['whatsapp وين', '/settings?tab=whatsapp', null],
      ['خش على التقارير', '/reports', null],
      ['هات الفروع', '/branches', null],
      ['كم موظف عندي', null, '4 موظف'],
      ['شو العروض', null, 'خصم 20'],
      ['زباين بلا جلسات', null, 'ليلى نور'],
      ['مين ناطر موعد', '/appointments/waitlist', 'نورا'],
      ['اي ساعة فاضي اليوم', '/appointments/gaps', '11:00'],
      ['اكثر خدمة', null, 'ليزر'],
      ['عايز اشوف الحضور', '/appointments/attendance', null],
      ['ابغى اشوف المنتجات', '/products', null],
      ['وين الاقي القوانين', '/website?tab=policies', null],
      ['دلني على المقالات', '/website?tab=blog', null],
      ['كم طلبية ناطرة', null, '2 ناطرة'],
      ['باقتي شو', null, 'trial'],
      ['وين رابط الحجز', null, 'https://x/book/1'],
      ['شووو ناقص', '/dashboard', 'خلصت 4 من 6'],
    ];
    cases.forEach(([q, nav, contains]) => {
      const r = planConsoleCommand(brief, q);
      expect(r, q).not.toBeNull();
      if (nav) expect(r.navigate, q).toBe(nav);
      if (contains) expect(r.answer, q).toContain(contains);
    });
  });

  it('concrete actions are not hijacked by how-to or navigation', () => {
    expect(planConsoleCommand(brief, 'ضيف زبون ليلى نور رقم 0521234567').action?.type).toBe('addCustomer');
    expect(planConsoleCommand(brief, 'بدي اضيف زبون ليلى نور رقم 0521234567').action?.type).toBe('addCustomer');
    expect(planConsoleCommand(brief, 'الغي حجز سحر حداد').action?.type).toBe('cancelAppointments');
    expect(planConsoleCommand(brief, 'بدي الغي حجز سحر حداد').action?.type).toBe('cancelAppointments');
    expect(planConsoleCommand(brief, 'دوّر على سحر حداد').answer).toContain('0535216847');
  });
});
