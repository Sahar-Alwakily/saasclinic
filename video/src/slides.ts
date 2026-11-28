export type Slide = {
  image: string;
  route: string;
  title: string;
  eyebrow: string;
  bullets: string[];
};

export const SLIDES: Slide[] = [
  {
    image: 'dashboard',
    route: '/dashboard',
    title: 'لوحة القيادة',
    eyebrow: 'نظرة واحدة على العيادة',
    bullets: ['ملخص حجوزات اليوم والشهر', 'حالة العيادة وصحة الحضور', 'الجدول القادم دون إعدادات معقّدة'],
  },
  {
    image: 'appointments',
    route: '/appointments',
    title: 'إدارة الحجوزات',
    eyebrow: 'يومي · أسبوعي · قائمة',
    bullets: ['جدول زمني واضح لكل موعد', 'تأكيد وإلغاء وإعادة جدلة', 'سجل كامل لكل تغيير'],
  },
  {
    image: 'waitlist',
    route: '/appointments/waitlist',
    title: 'قائمة الانتظار',
    eyebrow: 'لا تفقد عميلة بسبب امتلاء الجدول',
    bullets: ['طلبات انتظار مرتّبة حسب الحالة', 'ربط الشواغر بالعميلات المناسبات', 'إرسال عروض واتساب بضغطة'],
  },
  {
    image: 'gaps',
    route: '/appointments/gaps',
    title: 'المواعيد المتاحة',
    eyebrow: 'حوّل الوقت الفارغ إلى حجز',
    bullets: ['كشف الفجوات في الجدول تلقائياً', 'اقتراحات لكل يوم وفرع', 'إغلاق الفجوة بحجز جديد'],
  },
  {
    image: 'reminders',
    route: '/appointments/reminders',
    title: 'التذكيرات والقواعد',
    eyebrow: 'حضور أعلى بنسبة أقل من المتابعة اليدوية',
    bullets: ['قواعد تذكير تلقائية قبل الموعد', 'قوالب واتساب جاهزة', 'تتبّع الإرسال والتأكيد'],
  },
  {
    image: 'attendance',
    route: '/appointments/attendance',
    title: 'الحضور والغياب',
    eyebrow: 'سجل يومي دقيق',
    bullets: ['تسجيل الحضور في صف واحد', 'تمييز الغياب عن الإلغاء', 'مؤشرات حضور مباشرة'],
  },
  {
    image: 'customers',
    route: '/customers',
    title: 'سجلات العميلات',
    eyebrow: 'ملف سريري لكل عميلة',
    bullets: ['بحث سريع وترتيب حسب آخر زيارة', 'بيانات التواصل والملاحظات', 'فتح الملف السريري الكامل'],
  },
  {
    image: 'treatments',
    route: '/treatments',
    title: 'متابعة العلاجات',
    eyebrow: 'من الجلسة الأولى حتى النتيجة',
    bullets: ['مراحل العلاج واضحة لكل خطة', 'تعليمات جاهزة تُرسل للعميلة', 'متابعة تواريخ الجلسات القادمة'],
  },
  {
    image: 'services',
    route: '/services',
    title: 'الخدمات',
    eyebrow: 'كتالوج العيادة',
    bullets: ['بطاقات خدمة مرتّبة', 'المدة والتفاصيل في مكان واحد', 'ربط الخدمة بالحجوزات'],
  },
  {
    image: 'website',
    route: '/website',
    title: 'موقع العيادة',
    eyebrow: 'واجهتك أمام العميلات',
    bullets: ['معلومات الموقع والسياسات', 'مدونة ومحتوى تعليمي', 'تحديثات تظهر فوراً'],
  },
  {
    image: 'assistant',
    route: '/assistant',
    title: 'وَرَف الذكية',
    eyebrow: 'مساعد يعمل باسم العيادة',
    bullets: ['ردود جاهزة على الأسئلة الشائعة', 'مساعدة في تنسيق الحجوزات', 'توجيه العميلات للخدمات المناسبة'],
  },
  {
    image: 'winback',
    route: '/winback',
    title: 'استرجاع العميلات',
    eyebrow: 'العودة للعميلات اللاتي توقفن',
    bullets: ['قوائم حسب آخر زيارة', 'رسائل متابعة مخصّصة', 'قياس الاستجابة لكل حملة'],
  },
  {
    image: 'reports',
    route: '/reports',
    title: 'التقارير',
    eyebrow: 'قرارات مبنية على بيانات',
    bullets: ['مؤشرات الحجوزات والحضور', 'تحليلات الفرع والفريق', 'تقارير جاهزة للمشاركة'],
  },
  {
    image: 'team',
    route: '/team',
    title: 'الفريق والفروع',
    eyebrow: 'كل ما يرتبط بجدول العيادة',
    bullets: ['الموظفات والصلاحيات', 'الدوام والعطل', 'الفروع وجداولها'],
  },
  {
    image: 'staff',
    route: '/staff',
    title: 'الموظفات',
    eyebrow: 'حساب واضح لكل عضوة فريق',
    bullets: ['القسم والفرع لكل موظفة', 'إضافة حساب جديد بخطوات بسيطة', 'ربط الحساب بالحجوزات'],
  },
  {
    image: 'branches',
    route: '/branches',
    title: 'الفروع والجداول',
    eyebrow: 'عدة فروع — نظام واحد',
    bullets: ['عنوان وبيانات كل فرع', 'جدول دوام مستقل', 'حجوزات مرتبطة بكل فرع'],
  },
  {
    image: 'settings',
    route: '/settings',
    title: 'إعدادات العيادة',
    eyebrow: 'اضبط النظام على طريقة عملك',
    bullets: ['بيانات العيادة والتعريف', 'ربط واتساب والتكاملات', 'حفظ فوري لكل تعديل'],
  },
];

export const INTRO_FRAMES = 180;
export const SLIDE_FRAMES = 315;
export const OUTRO_FRAMES = 180;
export const TRANSITION_FRAMES = 16;
export const TOTAL_FRAMES =
  INTRO_FRAMES + SLIDES.length * SLIDE_FRAMES + OUTRO_FRAMES - (SLIDES.length + 1) * TRANSITION_FRAMES;
export const FPS = 30;
