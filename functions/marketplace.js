// السوق العام: قراءة عامة للمحلات المنشورة بس (بدون بيانات زباين).
import { getDatabase } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

const db = () => getDatabase();
const DAY = 24 * 60 * 60 * 1000;
const clean = (v, max = 200) => String(v || '').trim().slice(0, max);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

function publicProvider(id, info = {}, branches = {}) {
  const branch = Object.values(branches || {}).find((b) => b && (b.lat != null || b.address)) || {};
  const loc = info.location || branch.location || {};
  return {
    id,
    name: clean(info.name, 120),
    providerType: clean(info.providerType || 'aesthetic-clinic', 60),
    address: clean(info.address || branch.address, 200),
    phone: clean(info.phone || info.whatsapp || branch.phone, 40),
    logo: clean(info.logo || info.logoUrl || info.image, 500),
    lat: num(info.lat ?? loc.lat ?? branch.lat),
    lng: num(info.lng ?? loc.lng ?? branch.lng),
  };
}
const isPublic = (info) => info && info.isActive !== false && info.websitePublished !== false && info.name;
const liveStories = (stories = {}) => Object.entries(stories || {})
  .map(([id, s]) => ({ id, text: clean(s?.text, 300), image: clean(s?.image, 800), createdAt: Number(s?.createdAt) || 0 }))
  .filter((s) => s.createdAt > Date.now() - DAY && (s.text || s.image))
  .sort((a, b) => b.createdAt - a.createdAt);
const publicOffers = (groupOffers = {}, winbackOffers = {}) => [
  ...Object.entries(groupOffers || {}).map(([id, o]) => ({ id, title: clean(o?.title, 160), value: num(o?.value), discountType: clean(o?.discountType, 20), image: clean(o?.image, 800) })),
  ...Object.entries(winbackOffers || {}).filter(([, o]) => o?.status === 'approved' || o?.approved)
    .map(([id, o]) => ({ id, title: clean(o?.title || o?.name, 160), value: num(o?.value ?? o?.discount), discountType: clean(o?.discountType, 20) })),
].filter((o) => o.title);

export const getPublicMarketplace = onCall({ cors: true, invoker: 'public' }, async () => {
  const snap = await db().ref('clinics').get();
  const providers = [];
  snap.forEach((child) => {
    const data = child.val() || {};
    if (!isPublic(data.info)) return;
    providers.push({
      ...publicProvider(child.key, data.info, data.branches),
      servicesCount: Object.keys(data.services || {}).length,
      offers: publicOffers(data.groupOffers, data.winbackOffers).slice(0, 3),
      stories: liveStories(data.stories).slice(0, 5),
    });
  });
  return { providers };
});

export const getPublicProvider = onCall({ cors: true, invoker: 'public' }, async (request) => {
  const clinicId = clean(request.data?.clinicId, 80).replace(/[.#$[\]/]/g, '');
  if (!clinicId) throw new HttpsError('invalid-argument', 'الرابط غير صالح');
  const snap = await db().ref(`clinics/${clinicId}`).get();
  const data = snap.val() || {};
  if (!isPublic(data.info)) throw new HttpsError('not-found', 'المحل غير موجود');
  return {
    provider: publicProvider(clinicId, data.info, data.branches),
    services: Object.entries(data.services || {}).map(([id, s]) => ({
      id, name: clean(s?.name, 160), section: clean(s?.category || s?.section, 80),
      price: num(s?.price), duration: num(s?.duration),
    })).filter((s) => s.name),
    offers: publicOffers(data.groupOffers, data.winbackOffers),
    stories: liveStories(data.stories),
  };
});
