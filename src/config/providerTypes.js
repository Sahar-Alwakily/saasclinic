// مجموعات المزوّدين وأنواعهم. المفعّلة هسا: الصحة والجمال بس،
// وباقي المجموعات بتضل «قريباً» مقفلة لحد ما تتجهز.
// كل نوع إله ميزاته: اللي ما بيناسبه ما بينعرض له (مثلاً الصالون
// ما بينعرض له متابعة علاجات ولا صحتها).

export const PROVIDER_GROUPS = [
  { id: 'health-beauty', name: 'الصحة والجمال', active: true },
  { id: 'food', name: 'الطعام والطلبات', active: false },
  { id: 'home', name: 'صيانة منزلية', active: false },
  { id: 'events', name: 'المناسبات والفعاليات', active: false },
  { id: 'entertainment', name: 'الترفيه والتجارب', active: false },
  { id: 'shopping', name: 'التسوق والمتاجر', active: false },
  { id: 'travel', name: 'السفر والتنقل', active: false },
  { id: 'discover', name: 'اكتشف واحجز', active: false },
];

// الميزات اللي بتتحدد حسب النوع (فوق حدود الباقة):
// treatments متابعة العلاجات والجلسات · health صحتها بالملف ·
// products المنتجات والطلبيات (للكل، حتى الأسنان والطبية) · articles مقالات الموقع
const ALL_ON = { treatments: true, health: true, products: true, articles: true };
const NO_CARE = { treatments: false, health: false, products: true, articles: true };

export const PROVIDER_TYPES = [
  {
    id: 'aesthetic-clinic', group: 'health-beauty', name: 'عيادة تجميل وليزر',
    place: 'العيادة', features: { ...ALL_ON },
    serviceCategories: [
      { id: 'laser', name: 'ليزر' }, { id: 'vitamins', name: 'فيتامينات' },
      { id: 'cosmetica', name: 'كوسميتيكا' }, { id: 'beauty', name: 'تجميل' },
      { id: 'general', name: 'عام' },
    ],
  },
  {
    id: 'skincare', group: 'health-beauty', name: 'عناية بالبشرة وليزر',
    place: 'العيادة', features: { ...ALL_ON },
    serviceCategories: [
      { id: 'laser', name: 'ليزر' }, { id: 'cosmetica', name: 'كوسميتيكا' },
      { id: 'beauty', name: 'تجميل' }, { id: 'general', name: 'عام' },
    ],
  },
  {
    id: 'dental', group: 'health-beauty', name: 'عيادة أسنان',
    place: 'العيادة', features: { ...ALL_ON },
    serviceCategories: [
      { id: 'general', name: 'عام' }, { id: 'beauty', name: 'تجميل أسنان' },
    ],
  },
  {
    id: 'medical', group: 'health-beauty', name: 'عيادة طبية / أطباء',
    place: 'العيادة', features: { ...ALL_ON },
    serviceCategories: [{ id: 'general', name: 'عام' }],
  },
  {
    id: 'physio', group: 'health-beauty', name: 'علاج طبيعي',
    place: 'العيادة', features: { ...ALL_ON },
    serviceCategories: [{ id: 'general', name: 'عام' }],
  },
  {
    id: 'lab', group: 'health-beauty', name: 'مختبر وفحوصات',
    place: 'المختبر', features: { treatments: false, health: true, products: true, articles: false },
    serviceCategories: [{ id: 'general', name: 'فحوصات' }],
  },
  {
    id: 'pharmacy', group: 'health-beauty', name: 'صيدلية',
    place: 'الصيدلية', features: { treatments: false, health: false, products: true, articles: true },
    serviceCategories: [{ id: 'general', name: 'عام' }],
  },
  {
    id: 'salon', group: 'health-beauty', name: 'صالون شعر وأظافر',
    place: 'الصالون', features: { ...NO_CARE },
    serviceCategories: [
      { id: 'hair', name: 'شعر' }, { id: 'nails', name: 'أظافر' },
      { id: 'beauty', name: 'عناية' }, { id: 'general', name: 'عام' },
    ],
  },
  {
    id: 'massage', group: 'health-beauty', name: 'مساج وعناية بالقدمين',
    place: 'المكان', features: { ...NO_CARE },
    serviceCategories: [
      { id: 'beauty', name: 'عناية' }, { id: 'general', name: 'عام' },
    ],
  },
  {
    id: 'spa', group: 'health-beauty', name: 'حمام بخار وساونا',
    place: 'المكان', features: { ...NO_CARE },
    serviceCategories: [
      { id: 'beauty', name: 'عناية' }, { id: 'general', name: 'عام' },
    ],
  },
  {
    id: 'fitness', group: 'health-beauty', name: 'رياضة ولياقة',
    place: 'النادي', features: { treatments: false, health: true, products: true, articles: true },
    serviceCategories: [
      { id: 'general', name: 'تدريب' }, { id: 'beauty', name: 'عناية' },
    ],
  },
  {
    id: 'photo-studio', group: 'health-beauty', name: 'استوديو تصوير',
    place: 'الاستوديو', features: { treatments: false, health: false, products: true, articles: false },
    serviceCategories: [{ id: 'general', name: 'جلسات تصوير' }],
  },
];

export const DEFAULT_PROVIDER_TYPE = 'aesthetic-clinic';

export const providerTypeById = (id) =>
  PROVIDER_TYPES.find((t) => t.id === id) || PROVIDER_TYPES[0];

// العيادات القديمة بدون نوع بتضل عيادة تجميل (كل شي بينعرض زي قبل)
export const resolveProviderType = (clinicInfo) =>
  providerTypeById(clinicInfo?.providerType || DEFAULT_PROVIDER_TYPE);

export const providerHasFeature = (clinicInfo, feature) =>
  resolveProviderType(clinicInfo).features[feature] !== false;

export const serviceCategoriesFor = (clinicInfo) =>
  resolveProviderType(clinicInfo).serviceCategories;

export const activeProviderTypes = () =>
  PROVIDER_TYPES.filter((t) => PROVIDER_GROUPS.find((g) => g.id === t.group)?.active);
