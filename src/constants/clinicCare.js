export const WHATSAPP_TEMPLATE_ID = 'HX99ea210d242b8206801b26eaf0c5bd15';

export const SERVICE_CATEGORIES = [
  { id: 'laser', name: 'ليزر' },
  { id: 'vitamins', name: 'فيتامينات' },
  { id: 'cosmetica', name: 'كوسميتيكا' },
  { id: 'beauty', name: 'تجميل' },
  { id: 'general', name: 'عام' },
];

// تنظيف اسم/عنوان مكتوب يدوياً بدون ما تروح المسافات بين الكلمات:
// مسافات غير عادية (NBSP من اللصق، تاب) بتصير مسافة عادية، والحروف
// صفرية العرض بتروح، والمسافات المتكررة بتصير وحدة — والكلمات بتضل مفصولة.
export function cleanLabel(value) {
  return String(value ?? '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000\t]+/g, ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// اسم القسم زي ما كتبته صاحب المحل؛ الأقسام القديمة المحفوظة برموز
// (laser/beauty...) بتتعرض باسمها العربي، و«عام» ما بينعرض.
export function sectionLabel(category) {
  const id = cleanLabel(category);
  if (!id || id === 'general' || id === 'all') return '';
  return SERVICE_CATEGORIES.find((c) => c.id === id)?.name || id;
}

// أقسام الخدمات الموجودة فعلياً عند المحل بس، بدون «عام»:
// التصنيف بيظهر لما في خدمة منه، و«عام» ما بينعرض كزر أبداً.
export function presentServiceCategories(services, knownCategories = []) {
  const present = [...new Set((services || []).map((s) => cleanLabel(s?.category)).filter(Boolean))]
    .filter((id) => id !== 'general' && id !== 'all');
  const order = [...knownCategories, ...SERVICE_CATEGORIES].map((c) => c.id);
  const labelOf = (id) => knownCategories.find((c) => c.id === id)?.name || sectionLabel(id) || id;
  return present
    .sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia === -1 && ib === -1) return String(a).localeCompare(String(b), 'ar');
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    })
    .map((id) => ({ id, name: labelOf(id) }));
}

export const LASER_ZONES = [
  { id: 'hands', label: 'اليدين' },
  { id: 'half_hands', label: 'نصف اليدين' },
  { id: 'abdomen', label: 'البطن' },
  { id: 'face', label: 'الوجه' },
  { id: 'half_legs', label: 'نصف الساقين' },
  { id: 'underarms', label: 'تحت الإبط' },
  { id: 'bikini', label: 'bikini' },
  { id: 'full_legs', label: 'الساقين كامل' },
  { id: 'back', label: 'الظهر' },
  { id: 'neck', label: 'الرقبة' },
];

export const DEFAULT_INSTRUCTIONS = {
  laser: {
    during: ['تجنّب الشمس المباشرة يوم الجلسة.', 'أبلغ العيادة بأي تحسّس على المنطقة.'],
    after: ['رطّب المنطقة حسب توجيه المختص.', 'لا تزيلِ القشور يدوياً.'],
  },
  botox: {
    during: ['اجلس بثبات أثناء الحقن.', 'أخبر الطبيبة بأي أدوية سيولة.'],
    after: ['لا تنحني بشدة أول ساعات.', 'لا تمسّي مكان الحقن.'],
  },
  filler: {
    during: ['أخبرنا بأي حساسية سابقة للفيلر.', 'أزل المكياج قبل الجلسة.'],
    after: ['كمّادات باردة عند التورّم.', 'تجنّب الرياضة العنيفة 24 ساعة.'],
  },
  glow: {
    during: ['البشرة نظيفة بدون كريمات ثقيلة.', 'أخبرنا إن كنتِ حاملاً.'],
    after: ['واقي شمس يومياً.', 'تجنّب الساونا أسبوعاً إن طُلب.'],
  },
  default: {
    during: ['اتّبع تعليمات العيادة المكتوبة لهذه الجلسة.'],
    after: ['راجع العيادة عند أي احمرار غير معتاد.'],
  },
};

export function matchInstructionKey(serviceName = '') {
  const s = String(serviceName);
  if (/ليزر|laser/i.test(s)) return 'laser';
  if (/بوتوكس|botox/i.test(s)) return 'botox';
  if (/فيلر|filler/i.test(s)) return 'filler';
  if (/نضارة|glow/i.test(s)) return 'glow';
  return 'default';
}

export function phaseLabel(phase) {
  return phase === 'after' ? 'بعد العلاج' : 'أثناء العلاج';
}
