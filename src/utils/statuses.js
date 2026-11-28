// حالات المواعيد المشتركة — مصدر واحد للحقيقة (single source of truth)
// حجز حي يشغل فتحة ويستحق تذكيراً (إعادة الجدولة تحدّث الموعد نفسه بتاريخه الجديد)
export const BOOKABLE_STATUSES = ['pending', 'confirmed', 'rescheduled'];
// حالات تحرّر الفتحة ولا تعد ظهوراً للعميلة
export const GONE_STATUSES = ['cancelled', 'noshow'];

export const APT_STATUSES = [
  { id: 'pending', label: 'تحتاج تأكيد العميلة', short: 'معلّق' },
  { id: 'confirmed', label: 'مؤكد', short: 'مؤكد' },
  { id: 'rescheduled', label: 'أُعيدت جدولته', short: 'مُجدولة' },
  { id: 'cancelled', label: 'ملغي', short: 'ملغى' },
  { id: 'attended', label: 'حضر', short: 'حضرت' },
  { id: 'noshow', label: 'لم يحضر', short: 'غياب' },
];
