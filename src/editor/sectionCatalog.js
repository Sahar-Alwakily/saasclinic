import { newSectionId } from '../sections/defaultSections';
import { SECTION_REGISTRY } from '../sections';
import { cleanLabel } from '../constants/clinicCare';

/** أسماء عربية لأنواع الأقسام */
export const SECTION_LABELS = {
  hero: 'البانر',
  services: 'الجلسات',
  doctors: 'المختص',
  products: 'المنتجات',
  blog: 'المقالات',
  branches: 'الفروع',
  contact: 'التواصل',
  about: 'عن المكان',
  testimonials: 'آراء الزباين',
  faq: 'الأسئلة',
  whyChooseUs: 'لماذا نحن',
  whatsappCta: 'واتساب',
};

const DEFAULT_SETTINGS = {
  hero: { title: '', subtitle: '', image: '', ctaText: '' },
  services: { title: '', limit: 12 },
  doctors: { title: '' },
  about: { title: '', description: '', image: '' },
  products: { title: '' },
  blog: { title: 'المقالات' },
  testimonials: { title: '', items: [] },
  faq: {
    title: 'أسئلة شائعة',
    items: [
      { question: 'كم تستغرق الجلسة؟', answer: 'المدة مكتوبة في صفحة الجلسة، ويُؤكَّد الوقت عند اختيار الموعد.' },
      { question: 'كيف أحجز؟', answer: 'اختار الفرع ثم اليوم من جدول دوام المختص.' },
    ],
  },
  branches: { title: '' },
  contact: { title: 'تواصل معنا', phone: '', address: '', mapEmbed: '' },
  whyChooseUs: { title: 'لماذا تختار محلنا؟', description: '', features: [] },
  whatsappCta: { title: 'احجز عبر واتساب', subtitle: 'رسالة مباشرة لمحلك — بدون وسيط.' },
};

/** حقول اللوحة حسب النوع */
export const SECTION_FIELDS = {
  hero: [
    { key: 'title', label: 'العنوان', kind: 'textarea' },
    { key: 'subtitle', label: 'النص الفرعي', kind: 'textarea' },
    { key: 'image', label: 'صورة الغلاف', kind: 'image' },
    { key: 'ctaText', label: 'نص الزر', kind: 'text' },
  ],
  services: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'limit', label: 'عدد الجلسات المعروضة', kind: 'number' },
  ],
  doctors: [{ key: 'title', label: 'العنوان', kind: 'text' }],
  about: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'description', label: 'الوصف', kind: 'textarea' },
    { key: 'image', label: 'الصورة', kind: 'image' },
  ],
  products: [{ key: 'title', label: 'العنوان', kind: 'text' }],
  blog: [{ key: 'title', label: 'العنوان', kind: 'text' }],
  testimonials: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'items', label: 'الآراء', kind: 'quotes' },
  ],
  faq: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'items', label: 'الأسئلة', kind: 'faqs' },
  ],
  branches: [{ key: 'title', label: 'العنوان', kind: 'text' }],
  contact: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'phone', label: 'الهاتف', kind: 'text' },
    { key: 'address', label: 'العنوان الجغرافي', kind: 'textarea' },
    { key: 'mapEmbed', label: 'رابط تضمين الخريطة', kind: 'url' },
  ],
  whyChooseUs: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'description', label: 'الوصف', kind: 'textarea' },
    { key: 'features', label: 'النقاط', kind: 'strings' },
  ],
  whatsappCta: [
    { key: 'title', label: 'العنوان', kind: 'text' },
    { key: 'subtitle', label: 'النص الفرعي', kind: 'textarea' },
  ],
};

export function sectionLabel(type) {
  return SECTION_LABELS[type] || type;
}

/** أنواع يمكن إضافتها الآن (المسجّلة في المحرّك) */
export function addableTypes() {
  return Object.keys(SECTION_REGISTRY);
}

export function createSection(type) {
  return {
    id: newSectionId(),
    type,
    // الآراء بتضل مخفية لحد ما تنكتب آراء حقيقية وتتفعّل يدوياً
    visible: type !== 'testimonials',
    settings: { ...(DEFAULT_SETTINGS[type] || {}) },
  };
}

// عناوين/نصوص الأقسام المحفوظة بتتنظف بمسافات عادية بين الكلمات
// (بدون حذفها) حتى الاسم متعدد الكلمات يضل مقروء زي ما انكتب.
const LABEL_KEYS = ['title', 'subtitle', 'ctaText', 'name', 'question'];
function cleanSettings(settings) {
  if (!settings || typeof settings !== 'object') return settings;
  const out = { ...settings };
  LABEL_KEYS.forEach((key) => {
    if (typeof out[key] === 'string') out[key] = cleanLabel(out[key]);
  });
  if (Array.isArray(out.items)) {
    out.items = out.items.map((item) => (item && typeof item === 'object' ? cleanSettings(item) : item));
  }
  if (Array.isArray(out.features)) {
    out.features = out.features.map((f) => (typeof f === 'string' ? cleanLabel(f) : f));
  }
  return out;
}

export function normalizeSections(raw) {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw)
      : null;
  if (!list) return null;
  return list
    .filter((s) => s && s.id && s.type)
    .map((s) => ({ ...s, settings: cleanSettings(s.settings || {}) }));
}
