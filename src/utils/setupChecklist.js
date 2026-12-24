// قائمة تجهيز العيادة بأول شاشة: الحالة مشتقة من البيانات الحقيقية،
// وما بينحفظ إلا تأجيل خطوة («بعدين»)، ومشاركة الرابط، وإخفاء القائمة.
// الخطوة المؤجلة ليست منجزة: لا تُحسب في التقدم ولا تجعل المحل جاهزًا.
import { defaultBranchOf } from './specialists';
import { cleanLocation } from './location';

export function isWhatsAppOnline(onboarding) {
  if (!onboarding) return false;
  return String(onboarding.senderStatus || '').toUpperCase() === 'ONLINE'
    || onboarding.status === 'online';
}

function ownerHasActiveDay(schedules, ownerId) {
  if (!ownerId || !schedules) return false;
  return Object.entries(schedules).some(([key, value]) => {
    if (!key.endsWith(`_${ownerId}`) || !value || typeof value !== 'object') return false;
    return [0, 1, 2, 3, 4, 5, 6].some((d) => value[`day_${d}`]?.active);
  });
}

export function deriveSetupSteps({
  branches = [],
  schedules = {},
  owner = null,
  services = [],
  whatsappOnline = false,
  info = null,
} = {}) {
  const saved = info?.setupChecklist || {};
  const branch = defaultBranchOf(branches);
  const ownerOff = owner?.isSpecialist === false;

  const steps = [
    {
      id: 'branch',
      label: 'فرعك',
      hint: branch ? 'اكتب عنوان فرعك عشان يطلع بالحجز' : 'ضيف فرعك وعنوانه',
      done: branches.some((b) => String(b?.address || '').trim()),
      to: branch ? `/branches?edit=${branch.id}` : '/branches',
      actionLabel: branch ? 'اكتب العنوان' : 'ضيف الفرع',
    },
    {
      id: 'location',
      label: 'حدد موقع محلك على الخريطة',
      hint: 'اختياري — عشان الزباين يوصلوا لك بسهولة، وتقدر تكمله بعدين',
      done: branches.some((b) => cleanLocation(b?.location))
        || !!cleanLocation(info?.location),
      skipped: !!saved.locationSkippedAt,
      to: branch ? `/branches?edit=${branch.id}` : '/branches',
      actionLabel: 'حدد الموقع',
    },
    {
      id: 'schedule',
      label: 'دوامك',
      hint: ownerOff ? 'تمام، الجلسات عالموظفين' : 'حدّد أيام وساعات دوامك',
      done: ownerOff || ownerHasActiveDay(schedules, owner?.id),
      to: '/appointments/schedule',
      actionLabel: 'حدّد دوامك',
    },
    {
      id: 'service',
      label: 'أول خدمة',
      hint: 'ضيف خدمة وحدة عالأقل عشان تنحجز',
      done: (services || []).length >= 1,
      to: '/services?new=1',
      actionLabel: 'ضيف خدمة',
    },
    {
      id: 'whatsapp',
      label: 'اربط واتساب',
      hint: 'عشان توصل التذكيرات للزباين',
      done: !!whatsappOnline,
      skipped: !!saved.whatsappSkippedAt,
      to: '/settings?tab=whatsapp',
      actionLabel: 'اربط واتساب',
    },
    {
      id: 'share',
      label: 'شارك رابط الحجز',
      hint: 'ابعته لزباينك عشان يحجزوا لحالهم',
      done: !!saved.sharedAt,
      to: '',
      actionLabel: 'شارك الرابط',
    },
  ];

  // «بعدين» تأجيل فقط: الخطوة تبقى غير منجزة، لكنها لا تحجب الخطوة التالية.
  const withStatus = steps.map((s) => ({
    ...s,
    skipped: !s.done && !!s.skipped,
    status: s.done ? 'done' : s.skipped ? 'skipped' : 'todo',
  }));
  const doneCount = withStatus.filter((s) => s.done).length;
  const skippedCount = withStatus.filter((s) => s.skipped).length;
  const next = withStatus.find((s) => !s.done && !s.skipped) || null;
  return {
    steps: withStatus,
    doneCount,
    skippedCount,
    remainingCount: withStatus.length - doneCount,
    total: withStatus.length,
    nextStepId: next?.id || null,
    // الجاهزية من الإنجاز الفعلي فقط، فلا يكتمل المحل بخطوة مؤجلة.
    allDone: doneCount === withStatus.length,
    dismissed: !!saved.dismissedAt,
  };
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
export function arNumber(value) {
  return String(value).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}
