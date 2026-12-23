// قائمة تجهيز العيادة بأول شاشة: الحالة مشتقة من البيانات الحقيقية،
// وما بينحفظ إلا «بعدين» للواتساب، ومشاركة الرابط، وإخفاء القائمة.
import { defaultBranchOf } from './specialists';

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
      hint: branch ? 'اكتبي عنوان فرعك عشان يطلع بالحجز' : 'ضيفي فرعك وعنوانه',
      done: branches.some((b) => String(b?.address || '').trim()),
      to: branch ? `/branches?edit=${branch.id}` : '/branches',
      actionLabel: branch ? 'اكتبي العنوان' : 'ضيفي الفرع',
    },
    {
      id: 'schedule',
      label: 'دوامك',
      hint: ownerOff ? 'تمام، الجلسات عالموظفات' : 'حددي أيام وساعات دوامك',
      done: ownerOff || ownerHasActiveDay(schedules, owner?.id),
      to: '/appointments/schedule',
      actionLabel: 'حددي دوامك',
    },
    {
      id: 'service',
      label: 'أول خدمة',
      hint: 'ضيفي خدمة وحدة عالأقل عشان تنحجز',
      done: (services || []).length >= 1,
      to: '/services?new=1',
      actionLabel: 'ضيفي خدمة',
    },
    {
      id: 'whatsapp',
      label: 'اربطي واتساب',
      hint: 'عشان توصل التذكيرات للزبونات',
      done: !!whatsappOnline || !!saved.whatsappSkippedAt,
      to: '/settings?tab=whatsapp',
      actionLabel: 'اربطي واتساب',
    },
    {
      id: 'share',
      label: 'شاركي رابط الحجز',
      hint: 'ابعتيه لزبوناتك عشان يحجزوا لحالهن',
      done: !!saved.sharedAt,
      to: '',
      actionLabel: 'شاركي الرابط',
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done) || null;
  return {
    steps,
    doneCount,
    total: steps.length,
    nextStepId: next?.id || null,
    allDone: doneCount === steps.length,
    dismissed: !!saved.dismissedAt,
  };
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
export function arNumber(value) {
  return String(value).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}
