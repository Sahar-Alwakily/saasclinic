// حالات المواعيد المشتركة — مصدر واحد للحقيقة (single source of truth)
// حجز حي يشغل وقت فاضي ويستحق تذكيراً (إعادة الجدولة تحدّث الموعد نفسه بتاريخه الجديد)
export const BOOKABLE_STATUSES = ['pending', 'confirmed', 'rescheduled'];
// حالات تحرّر الوقت الفاضي ولا تعد ظهوراً للزبونة
export const GONE_STATUSES = ['cancelled', 'noshow'];

export const APT_STATUSES = [
  { id: 'pending', label: 'تحتاج تأكيد الزبونة', short: 'ناطرة تأكيد' },
  { id: 'confirmed', label: 'مؤكد', short: 'مؤكد' },
  { id: 'rescheduled', label: 'أُعيدت جدولته', short: 'مُجدولة' },
  { id: 'cancelled', label: 'ملغي', short: 'ملغى' },
  { id: 'attended', label: 'حضر', short: 'حضرت' },
  { id: 'noshow', label: 'لم يحضر', short: 'غياب' },
];
