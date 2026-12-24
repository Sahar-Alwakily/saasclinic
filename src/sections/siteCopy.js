// صياغات الموقع الشخصي حسب نوع المزوّد — القالب ما بيفرض كلام تجميل
// على صالون أو مختبر أو استوديو. العنوان المحفوظ من صاحب المحل بيضل
// زي ما هو، إلا العناوين الافتراضية القديمة (كانت تجميلية للكل) فبتتبدل
// بصياغة النوع الحالي.

const COPY = {
  'aesthetic-clinic': {
    place: 'العيادة', servicesTitle: 'علاجات البشرة والتجميل', serviceKicker: 'جلسة تجميل',
    servicesLead: 'خدماتنا', servicesAccent: 'التجميلية',
    servicesSubtitle: (n) => `اكتشف مجموعة من أفضل الخدمات التجميلية مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `جمالك يبدأ من الداخل\nمع ${d}`, specialty: 'مختص في الطب التجميلي',
    aboutTitle: 'عن العيادة', branchesTitle: 'فروع العيادة', specialistKicker: 'أخصائي البشرة',
    productsTitle: 'بوتيك العناية', productsKicker: 'روتين منزلي', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} خدمات التجميل والعناية التي تهدف إلى تعزيز جمالك الطبيعي.`,
    ctaText: 'احجز استشارة البشرة', whatsappLabel: 'واتساب العيادة', policiesTitle: 'قوانين العيادة',
    emptyServices: 'الجلسات تُحدَّث قريباً', bookConsult: 'احجز استشارة',
  },
  skincare: {
    place: 'العيادة', servicesTitle: 'علاجات البشرة والليزر', serviceKicker: 'جلسة عناية',
    servicesLead: 'خدماتنا', servicesAccent: 'للبشرة والليزر',
    servicesSubtitle: (n) => `اكتشف خدمات العناية بالبشرة والليزر مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `بشرة صحية تبدأ من هنا\nمع ${d}`, specialty: 'مختص في العناية بالبشرة والليزر',
    aboutTitle: 'عن العيادة', branchesTitle: 'فروع العيادة', specialistKicker: 'أخصائي البشرة',
    productsTitle: 'منتجات العناية', productsKicker: 'روتين منزلي', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} خدمات العناية بالبشرة والليزر بخطط واضحة تناسب بشرتك.`,
    ctaText: 'احجز استشارة البشرة', whatsappLabel: 'واتساب العيادة', policiesTitle: 'قوانين العيادة',
    emptyServices: 'الجلسات تُحدَّث قريباً', bookConsult: 'احجز استشارة',
  },
  dental: {
    place: 'العيادة', servicesTitle: 'خدمات طب وتجميل الأسنان', serviceKicker: 'علاج أسنان',
    servicesLead: 'خدماتنا', servicesAccent: 'للأسنان',
    servicesSubtitle: (n) => `اكتشف خدمات طب وتجميل الأسنان مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `ابتسامتك بأيدٍ أمينة\nمع ${d}`, specialty: 'مختص في طب الأسنان',
    aboutTitle: 'عن العيادة', branchesTitle: 'فروع العيادة', specialistKicker: 'طبيب الأسنان',
    productsTitle: 'منتجات العناية بالأسنان', productsKicker: 'عناية يومية', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} خدمات طب وتجميل الأسنان بعناية ومتابعة واضحة.`,
    ctaText: 'احجز موعد أسنان', whatsappLabel: 'واتساب العيادة', policiesTitle: 'قوانين العيادة',
    emptyServices: 'الخدمات تُحدَّث قريباً', bookConsult: 'احجز موعد',
  },
  medical: {
    place: 'العيادة', servicesTitle: 'الخدمات الطبية', serviceKicker: 'خدمة طبية',
    servicesLead: 'خدماتنا', servicesAccent: 'الطبية',
    servicesSubtitle: (n) => `اكتشف الخدمات الطبية مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `صحتك أولويتنا\nمع ${d}`, specialty: 'طبيب مختص',
    aboutTitle: 'عن العيادة', branchesTitle: 'فروع العيادة', specialistKicker: 'الطبيب المختص',
    productsTitle: 'المنتجات', productsKicker: 'منتجات متوفرة', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} خدمات طبية ومتابعة صحية بعناية واهتمام.`,
    ctaText: 'احجز موعد', whatsappLabel: 'واتساب العيادة', policiesTitle: 'قوانين العيادة',
    emptyServices: 'الخدمات تُحدَّث قريباً', bookConsult: 'احجز موعد',
  },
  lab: {
    place: 'المختبر', servicesTitle: 'الفحوصات والتحاليل', serviceKicker: 'فحص مخبري',
    servicesLead: 'فحوصاتنا', servicesAccent: 'المخبرية',
    servicesSubtitle: (n) => `اكتشف الفحوصات والتحاليل المتوفرة في ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `نتائج دقيقة وموثوقة\nمع ${d}`, specialty: 'مختص في الفحوصات المخبرية',
    aboutTitle: 'عن المختبر', branchesTitle: 'فروع المختبر', specialistKicker: 'المختص',
    productsTitle: 'المنتجات', productsKicker: 'منتجات متوفرة', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} فحوصات وتحاليل مخبرية بدقة وسرعة.`,
    ctaText: 'احجز فحص', whatsappLabel: 'واتساب المختبر', policiesTitle: 'قوانين المختبر',
    emptyServices: 'الفحوصات تُحدَّث قريباً', bookConsult: 'احجز فحص',
  },
  pharmacy: {
    place: 'الصيدلية', servicesTitle: 'خدمات الصيدلية', serviceKicker: 'خدمة صيدلانية',
    servicesLead: 'خدماتنا', servicesAccent: 'الصيدلانية',
    servicesSubtitle: (n) => `اكتشف خدمات ${n} ومنتجاتها — وتواصل معنا بسهولة.`,
    heroFallback: (d) => `صحتك تهمنا\nمع ${d}`, specialty: 'صيدلي مختص',
    aboutTitle: 'عن الصيدلية', branchesTitle: 'فروع الصيدلية', specialistKicker: 'الصيدلي',
    productsTitle: 'منتجات الصيدلية', productsKicker: 'منتجات متوفرة', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} أدوية ومنتجات عناية مع إرشاد صيدلاني موثوق.`,
    ctaText: 'تواصل معنا', whatsappLabel: 'واتساب الصيدلية', policiesTitle: 'قوانين الصيدلية',
    emptyServices: 'الخدمات تُحدَّث قريباً', bookConsult: 'تواصل معنا',
  },
  salon: {
    place: 'الصالون', servicesTitle: 'خدمات الصالون', serviceKicker: 'خدمة صالون',
    servicesLead: 'خدماتنا', servicesAccent: 'في الصالون',
    servicesSubtitle: (n) => `اكتشف خدمات الشعر والعناية مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `إطلالتك تبدأ من هنا\nمع ${d}`, specialty: 'مختص في الشعر والعناية',
    aboutTitle: 'عن الصالون', branchesTitle: 'فروع الصالون', specialistKicker: 'المختص',
    productsTitle: 'منتجات العناية', productsKicker: 'منتجات متوفرة', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} خدمات شعر وعناية بإطلالة تناسبك.`,
    ctaText: 'احجز موعد', whatsappLabel: 'واتساب الصالون', policiesTitle: 'قوانين الصالون',
    emptyServices: 'الخدمات تُحدَّث قريباً', bookConsult: 'احجز موعد',
  },
  spa: {
    place: 'المكان', servicesTitle: 'خدمات الحمام والساونا', serviceKicker: 'جلسة استرخاء',
    servicesLead: 'خدماتنا', servicesAccent: 'للاسترخاء',
    servicesSubtitle: (n) => `اكتشف خدمات الحمام والساونا مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `وقت للراحة والاسترخاء\nمع ${d}`, specialty: 'مختص في العناية والاسترخاء',
    aboutTitle: 'عن المكان', branchesTitle: 'فروعنا', specialistKicker: 'المختص',
    productsTitle: 'منتجات العناية', productsKicker: 'منتجات متوفرة', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} تجربة حمام وساونا مريحة بعناية واهتمام.`,
    ctaText: 'احجز موعد', whatsappLabel: 'واتساب المكان', policiesTitle: 'قوانين المكان',
    emptyServices: 'الخدمات تُحدَّث قريباً', bookConsult: 'احجز موعد',
  },
  fitness: {
    place: 'النادي', servicesTitle: 'برامج التدريب واللياقة', serviceKicker: 'حصة تدريب',
    servicesLead: 'برامجنا', servicesAccent: 'التدريبية',
    servicesSubtitle: (n) => `اكتشف برامج التدريب واللياقة مع ${n} — واحجز حصتك بسهولة.`,
    heroFallback: (d) => `قوتك تبدأ من هنا\nمع ${d}`, specialty: 'مدرب لياقة مختص',
    aboutTitle: 'عن النادي', branchesTitle: 'فروع النادي', specialistKicker: 'المدرب',
    productsTitle: 'منتجات رياضية', productsKicker: 'منتجات متوفرة', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} برامج تدريب ولياقة تناسب هدفك ومستواك.`,
    ctaText: 'احجز حصة', whatsappLabel: 'واتساب النادي', policiesTitle: 'قوانين النادي',
    emptyServices: 'البرامج تُحدَّث قريباً', bookConsult: 'احجز حصة',
  },
  'photo-studio': {
    place: 'الاستوديو', servicesTitle: 'جلسات التصوير', serviceKicker: 'جلسة تصوير',
    servicesLead: 'جلساتنا', servicesAccent: 'للتصوير',
    servicesSubtitle: (n) => `اكتشف جلسات التصوير مع ${n} — واحجز موعدك بسهولة.`,
    heroFallback: (d) => `لحظاتك تستحق أن تُحفظ\nمع ${d}`, specialty: 'مصور مختص',
    aboutTitle: 'عن الاستوديو', branchesTitle: 'فروع الاستوديو', specialistKicker: 'المصور',
    productsTitle: 'منتجات وباقات', productsKicker: 'متوفر عندنا', testimonialsTitle: 'آراء الزباين',
    footerDesc: (n) => `نقدّم في ${n} جلسات تصوير احترافية لمناسباتك ولحظاتك.`,
    ctaText: 'احجز جلسة تصوير', whatsappLabel: 'واتساب الاستوديو', policiesTitle: 'قوانين الاستوديو',
    emptyServices: 'الجلسات تُحدَّث قريباً', bookConsult: 'احجز جلسة',
  },
};

export function siteCopy(clinic) {
  return COPY[clinic?.providerType] || COPY['aesthetic-clinic'];
}

// عناوين افتراضية قديمة انحفظت عند الكل بصياغة تجميلية — ما بتنحسب
// اختيار صاحب المحل، فبتنعرض بدالها صياغة نوعه الحالي.
const LEGACY_DEFAULTS = new Set([
  'علاجات البشرة والتجميل', 'خدماتنا التجميلية', 'عن العيادة', 'فروع العيادة',
  'بوتيك العناية', 'من غرفة العيادة', 'احجز استشارة البشرة',
]);

export function copyOr(saved, fallback) {
  const text = String(saved || '').trim();
  if (!text || LEGACY_DEFAULTS.has(text)) return fallback;
  return saved;
}
