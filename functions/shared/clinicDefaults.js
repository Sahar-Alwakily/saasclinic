import { randomUUID } from 'node:crypto';

export const TRIAL_DAYS = 14;
export const TRIAL_MAX_USERS = 3;

function newSectionId() {
  return randomUUID();
}

/** Server-owned copy of the default storefront sections used at client registration. */
export function createDefaultSections() {
  return [
    {
      id: newSectionId(),
      type: 'hero',
      visible: true,
      settings: {
        title: '',
        subtitle: '',
        image: '',
        ctaText: 'احجز استشارة البشرة',
      },
    },
    {
      id: newSectionId(),
      type: 'services',
      visible: true,
      settings: { title: 'علاجات البشرة والتجميل', limit: 12 },
    },
    { id: newSectionId(), type: 'doctors', visible: true, settings: {} },
    {
      id: newSectionId(),
      type: 'about',
      visible: true,
      settings: { title: 'عن العيادة', description: '', image: '' },
    },
    {
      id: newSectionId(),
      type: 'whyChooseUs',
      visible: true,
      settings: { title: 'لماذا تختار محلنا؟', description: '', features: [] },
    },
    { id: newSectionId(), type: 'products', visible: true, settings: { title: 'بوتيك العناية' } },
    {
      id: newSectionId(),
      type: 'testimonials',
      visible: true,
      settings: { title: 'من غرفة العيادة', items: [] },
    },
    { id: newSectionId(), type: 'blog', visible: true, settings: { title: 'المقالات' } },
    {
      id: newSectionId(),
      type: 'faq',
      visible: true,
      settings: {
        title: 'الأسئلة الشائعة',
        items: [
          { question: 'كم تستغرق الجلسة؟', answer: 'المدة مكتوبة في صفحة الجلسة، ويُؤكَّد الوقت عند اختيار الموعد.' },
          { question: 'كيف أحجز؟', answer: 'اختار الفرع ثم اليوم من جدول دوام المختص.' },
        ],
      },
    },
    { id: newSectionId(), type: 'branches', visible: true, settings: { title: 'فروع العيادة' } },
    {
      id: newSectionId(),
      type: 'contact',
      visible: true,
      settings: { title: 'تواصل معنا', phone: '', address: '', mapEmbed: '' },
    },
    {
      id: newSectionId(),
      type: 'whatsappCta',
      visible: true,
      settings: { title: 'احجز عبر واتساب', subtitle: 'رسالة مباشرة لمحلك — بدون وسيط.' },
    },
  ];
}

/** Mirrors mergePlan() maxUsers so the server cannot be bypassed from the UI. */
export function resolveMaxUsers(planId, planConfig) {
  const configured = planConfig?.[planId]?.maxUsers;
  if (configured === -1) return Infinity;
  if (Number.isFinite(Number(configured))) return Number(configured);
  if (planId === 'trial') return TRIAL_MAX_USERS;
  if (planId === 'starter') return 2;
  if (planId === 'pro') return 10;
  return Infinity;
}

/** الفرع الرئيسي اللي بينعمل مع العيادة الجديدة، عشان الحجز يشتغل من أول يوم. */
export function createDefaultBranch({ phone = '', now = Date.now(), location = null } = {}) {
  return {
    name: 'الفرع الرئيسي',
    phone,
    address: location?.address || '',
    ...(location ? { location } : {}),
    whatsapp: phone,
    hours: '',
    isDefault: true,
    createdAt: now,
  };
}

/** دوام صاحب المحل الافتراضي: الأحد–الخميس 9–5، والجمعة والسبت عطلة. */
export function createDefaultSchedule() {
  const schedule = { holidays: '' };
  for (let day = 0; day <= 6; day += 1) {
    schedule[`day_${day}`] = { active: day <= 4, start: 9, end: 17 };
  }
  return schedule;
}

/** صاحب المحل مختص من أول يوم، وبيعمل كل أنواع الجلسات. */
export function ownerSpecialistFields(branchId) {
  return { category: 'all', branch: branchId, isSpecialist: true };
}
