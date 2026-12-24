import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { database, functions } from '../APIFirebase/firebase';
import { FaTimes, FaCheck, FaShoppingBag, FaPlus, FaMinus, FaTrash } from 'react-icons/fa';

import SectionRenderer from '../engine/SectionRenderer';
import { clinicSections } from '../utils/clinicDraft';
import { getPreviewClinic } from '../components/themes/previewData';
import { DRAFT_STORAGE_KEY } from '../components/themes/themeUtils';
import { slotsForBooking } from '../utils/scheduleSlots';
import { mergeAptSettings, slotKey, manageUrl } from '../utils/appointmentOps';
import { publicPolicyList, withPublicPolicies } from '../utils/sitePolicies';
import { hasCap } from '../config/plans';
import { resolvePublicTheme } from '../utils/platformTemplates';
import { publicPlaces } from '../utils/publicPlaces';
import { useLocale } from '../context/LocaleContext';
import BeautyBookingWizard from '../components/public/BeautyBookingWizard';
import { useAuth } from '../context/AuthContext';

const publicCacheKey = (id) => `warafa_public_${id}`;

function readPublicClinic(clinicId, isDraft) {
  try {
    if (isDraft) {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      const draft = raw ? JSON.parse(raw) : null;
      if (draft?.clinicId === clinicId && draft.clinic) return draft.clinic;
    }
    const raw = sessionStorage.getItem(publicCacheKey(clinicId));
    const data = raw ? JSON.parse(raw) : null;
    return data?.clinic || null;
  } catch {
    return null;
  }
}

function writePublicClinic(clinicId, clinic) {
  try {
    if (clinicId && clinic) sessionStorage.setItem(publicCacheKey(clinicId), JSON.stringify({ clinic }));
  } catch {
    /* ignore */
  }
}

const PublicBooking = () => {
  const { t, dir } = useLocale();
  const { clinicId } = useParams();
  const [searchParams] = useSearchParams();
  const { user: authUser, userMeta: authMeta } = useAuth();
  // المعاينة قبل النشر لصاحب المحل المسجلة بس، مو لأي حدا معه الرابط
  const canPreview = !!authUser && (authMeta?.clinicId === clinicId || authMeta?.role === 'support');
  const isDraft = searchParams.get('draft') === '1' && canPreview;
  const adminPreview = searchParams.get('preview') === '1' && canPreview;
  const preview = useMemo(() => getPreviewClinic(clinicId), [clinicId]);
  const draftRef = useRef(null);
  const bootClinic = preview?.clinic || readPublicClinic(clinicId, isDraft);

  const [clinic, setClinic] = useState(bootClinic);
  const [services, setServices] = useState(preview?.services || []);
  const [products, setProducts] = useState(preview?.products || []);
  const [branches, setBranches] = useState(preview?.branches || []);
  const [posts, setPosts] = useState(preview?.posts || []);
  const [loading, setLoading] = useState(!bootClinic);

  const [cart, setCart] = useState([]);
  const [showCart, setShowCart] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState(1);
  const [orderData, setOrderData] = useState({ name: '', phone: '', address: '' });

  const [showBooking, setShowBooking] = useState(false);
  const [bookingStep, setBookingStep] = useState(1);
  const emptyBooking = { service: '', serviceId: '', specialistId: '', specialistName: '', date: '', time: '', name: '', phone: '', branchId: '', branchName: '' };
  const [bookingData, setBookingData] = useState(emptyBooking);
  const [isSuccess, setIsSuccess] = useState(false);
  const [schedules, setSchedules] = useState({});
  const [staff, setStaff] = useState([]);
  const [bookedKeys, setBookedKeys] = useState([]);
  const [aptSettings, setAptSettings] = useState(mergeAptSettings(null));
  const [policyOk, setPolicyOk] = useState(false);
  const [templates, setTemplates] = useState(null);
  const [planConfig, setPlanConfig] = useState(null);
  const [manageLink, setManageLink] = useState('');
  const [discountPreview, setDiscountPreview] = useState(null);
  const [successDiscount, setSuccessDiscount] = useState('');
  const orderKeyRef = useRef('');
  const queryApplied = useRef(false);

  useEffect(() => {
    const key = `cart_${clinicId}`;
    const savedCart = localStorage.getItem(key);
    if (!savedCart) return;
    try {
      const parsed = JSON.parse(savedCart);
      if (Array.isArray(parsed)) setCart(parsed);
      else localStorage.removeItem(key);
    } catch {
      localStorage.removeItem(key);
    }
  }, [clinicId]);

  useEffect(() => {
    if (cart.length > 0) localStorage.setItem(`cart_${clinicId}`, JSON.stringify(cart));
    else localStorage.removeItem(`cart_${clinicId}`);
  }, [cart, clinicId]);

  useEffect(() => {
    const applyDraft = (payload) => {
      if (!payload) return;
      draftRef.current = payload;
      const next = { ...(payload || {}), _demo: false };
      setClinic((prev) => ({ ...(prev || {}), ...next }));
      writePublicClinic(clinicId, next);
      try {
        sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ clinicId, clinic: payload }));
      } catch {
        /* ignore */
      }
      setLoading(false);
    };

    const fromStorage = () => {
      try {
        const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
        const draft = raw ? JSON.parse(raw) : null;
        if (draft?.clinicId === clinicId && draft.clinic) applyDraft(draft.clinic);
      } catch {
        /* ignore */
      }
    };

    if (isDraft) fromStorage();

    const onMsg = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window.parent) return;
      if (event.data?.type === 'clinic-draft' && event.data.clinicId === clinicId) {
        applyDraft(event.data.clinic);
      }
    };
    window.addEventListener('message', onMsg);
    if (isDraft || adminPreview) {
      try { window.parent.postMessage({ type: 'clinic-draft-ready', clinicId }, window.location.origin); } catch { /* ignore */ }
    }
    return () => window.removeEventListener('message', onMsg);
  }, [clinicId, isDraft, adminPreview]);

  useEffect(() => {
    if (!clinicId || preview) return;
    const unsubInfo = onValue(ref(database, `clinics/${clinicId}/info`), (snap) => {
      const val = snap.val();
      const next = val ? { ...val, ...(draftRef.current || {}) } : draftRef.current;
      setClinic(next);
      if (next) writePublicClinic(clinicId, next);
      setLoading(false);
    });
    const unsubServ = onValue(ref(database, `clinics/${clinicId}/services`), (snap) => {
      const val = snap.val();
      setServices(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
    });
    const unsubProd = onValue(ref(database, `clinics/${clinicId}/products`), (snap) => {
      const val = snap.val();
      setProducts(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
    });
    const unsubBranch = onValue(ref(database, `clinics/${clinicId}/branches`), (snap) => {
      const val = snap.val();
      setBranches(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
    });
    const unsubBlog = onValue(ref(database, `clinics/${clinicId}/blog`), (snap) => {
      const val = snap.val();
      setPosts(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
    });
    const unsubSched = onValue(ref(database, `clinics/${clinicId}/scheduleSettings`), (snap) => {
      setSchedules(snap.val() || {});
    });
    const unsubAptSet = onValue(ref(database, `clinics/${clinicId}/appointmentSettings`), (snap) => {
      setAptSettings(mergeAptSettings(snap.val()));
    });
    const unsubTpl = onValue(ref(database, 'platform/templates'), (snap) => setTemplates(snap.val()));
    const unsubPlans = onValue(ref(database, 'platform/planConfig'), (snap) => setPlanConfig(snap.val()));
    return () => { unsubInfo(); unsubServ(); unsubProd(); unsubBranch(); unsubBlog(); unsubSched(); unsubAptSet(); unsubTpl(); unsubPlans(); };
  }, [clinicId, preview]);

  // قائمة المستخدمين مش عامة؛ المختصين بينعرفوا من الخدمات المنشورة بس
  useEffect(() => {
    const byId = new Map();
    (services || []).forEach((sv) => {
      if (sv.specialistId) byId.set(sv.specialistId, { id: sv.specialistId, name: sv.specialistName || '', branch: sv.branchId || '', category: sv.category || 'all' });
    });
    setStaff([...byId.values()]);
  }, [services]);

  const refreshAvailability = useCallback(async () => {
    if (!clinicId || preview || isDraft || adminPreview) return;
    try {
      const getAvailability = httpsCallable(functions, 'getPublicBookingAvailability');
      const res = await getAvailability({ clinicId });
      setBookedKeys(Array.isArray(res.data?.bookedKeys) ? res.data.bookedKeys : []);
    } catch {
      // Keep the last known availability rather than exposing appointment records publicly.
    }
  }, [clinicId, preview, isDraft, adminPreview]);

  useEffect(() => {
    refreshAvailability();
    const timer = window.setInterval(refreshAvailability, 45000);
    return () => window.clearInterval(timer);
  }, [refreshAvailability]);

  const handleCheckout = async () => {
    if (!orderData.name || !orderData.phone || !orderData.address) return alert(t('book.fillAll'));
    if (preview || isDraft || adminPreview) {
      setCart([]);
      setCheckoutStep(3);
      return;
    }
    try {
      // Server recomputes prices/total from the DB; we send only ids + quantities.
      if (!orderKeyRef.current) {
        orderKeyRef.current = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g, '');
      }
      const createOrder = httpsCallable(functions, 'createPublicProductOrder');
      const res = await createOrder({
        clinicId,
        customer: orderData,
        items: cart.map((item) => ({ id: item.id, qty: item.qty || 1 })),
        idempotencyKey: orderKeyRef.current,
      });
      if (!res.data?.ok) return alert(t('book.error'));
      orderKeyRef.current = '';
      setCart([]);
      setCheckoutStep(3);
    } catch {
      alert(t('book.error'));
    }
  };

  const wbCampaignId = searchParams.get('wb') || '';
  useEffect(() => {
    if (!wbCampaignId || preview || isDraft || adminPreview) return undefined;
    const digits = bookingData.phone.replace(/\D/g, '');
    if (digits.length < 9) {
      setDiscountPreview(null);
      return undefined;
    }
    const timer = window.setTimeout(async () => {
      try {
        const fn = httpsCallable(functions, 'getWinbackOfferPreview');
        const res = await fn({
          clinicId,
          campaignId: wbCampaignId,
          phone: bookingData.phone,
          serviceId: bookingData.serviceId || '',
        });
        setDiscountPreview(res.data || null);
      } catch {
        setDiscountPreview(null);
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [wbCampaignId, bookingData.phone, bookingData.serviceId, clinicId, preview, isDraft, adminPreview]);

  const discountNotice = (() => {
    if (!wbCampaignId || !discountPreview) return null;
    if (discountPreview.eligible) {
      const priceText = discountPreview.finalPrice != null
        ? ` السعر بعد الخصم ${discountPreview.finalPrice} ₪ بدل ${discountPreview.basePrice} ₪.`
        : '';
      return { tone: 'ok', text: `خصمك جاهز: ${discountPreview.discountLabel || ''}${priceText}` };
    }
    const reasons = {
      not_target: 'هالرقم مو من اللي وصلهم العرض، فالخصم ما رح ينحسب على هالحجز.',
      already_used: 'استعملت هالعرض قبل، فالخصم ما رح ينحسب كمان مرة.',
      service_mismatch: 'العرض على خدمة ثانية، فالخصم ما رح ينحسب على هالخدمة.',
      offer_invalid_or_expired: 'العرض خلص أو مو صالح، فالخصم ما رح ينحسب.',
      campaign_not_active: 'هالحملة مو شغالة هسا، فالخصم ما رح ينحسب.',
    };
    return { tone: 'warn', text: reasons[discountPreview.reason] || 'الخصم ما رح ينحسب على هالحجز.' };
  })();

  const handleBookSubmit = async () => {
    if (!bookingData.branchId) return alert(t('book.pickBranchFirst'));
    if (preview || isDraft || adminPreview) {
      setIsSuccess(true);
      return;
    }
    try {
      if (publicPolicyList(clinic, aptSettings).length && !policyOk) return alert(t('book.policyAlert'));
      const createBooking = httpsCallable(functions, 'createPublicAppointment');
      const res = await createBooking({
        clinicId,
        customerName: bookingData.name,
        phoneNumber: bookingData.phone,
        service: bookingData.service,
        serviceId: bookingData.serviceId || '',
        specialistId: bookingData.specialistId || '',
        specialistName: bookingData.specialistName || '',
        branchId: bookingData.branchId,
        branchName: bookingData.branchName,
        date: bookingData.date,
        time: bookingData.time,
        campaignId: searchParams.get('wb') || '',
      });
      if (!res.data?.ok) return alert(t('book.error'));
      if (res.data.discountApplied) {
        setSuccessDiscount(`انحسب خصمك (${res.data.discountLabel || ''}): ${res.data.finalPrice} ₪ بدل ${res.data.basePrice} ₪.`);
      } else if (wbCampaignId) {
        setSuccessDiscount('الحجز تم، بس الخصم ما انحسب على هالرقم/الخدمة.');
      } else {
        setSuccessDiscount('');
      }
      setManageLink(manageUrl(clinicId, res.data.manageToken));
      setIsSuccess(true);
      refreshAvailability();
    } catch (error) {
      if (error.code === 'failed-precondition' || error.details?.code === 'failed-precondition') {
        alert(t('book.slotGone'));
        refreshAvailability();
      } else {
        alert(t('book.error'));
      }
    }
  };

  const applyServiceToBooking = (next, serviceId) => {
    const s = services.find((x) => x.id === serviceId);
    if (!s) return next;
    return {
      ...next,
      serviceId: s.id,
      service: s.title,
      specialistId: s.specialistId || '',
      specialistName: s.specialistName || '',
    };
  };

  const places = publicPlaces(clinic, branches);

  const openBooking = (opts = {}) => {
    let next = { ...emptyBooking };
    if (opts.serviceId) next = applyServiceToBooking(next, opts.serviceId);
    const picked = opts.branchId
      ? places.find((p) => p.id === opts.branchId)
      : (places.length === 1 ? places[0] : null);
    if (picked) {
      next.branchId = picked.id;
      next.branchName = opts.branchName || picked.name;
    }
    setBookingData(next);
    setIsSuccess(false);
    setShowBooking(true);
    if (next.branchId && next.serviceId) setBookingStep(3);
    else if (opts.branchId) setBookingStep(2);
    else setBookingStep(1);
  };

  useEffect(() => {
    if (queryApplied.current || loading || !clinic) return;
    const sid = searchParams.get('service');
    const bid = searchParams.get('branch');
    if (searchParams.get('book') !== '1') return;
    if (sid && services.length === 0) return;
    queryApplied.current = true;
    openBooking({ serviceId: sid || undefined, branchId: bid || undefined });
  }, [loading, clinic, services, branches, searchParams]);

  const selectedService = services.find((s) => s.id === bookingData.serviceId);
  // مختص الخدمة بس إذا لسا بيعمل جلسات؛ غير هيك منرجع لمختص الفرع
  const assignedSpecialist = staff.find((u) => u.id === bookingData.specialistId);
  const resolvedSpecialistId = assignedSpecialist?.id
    || staff.find((u) => u.branch === bookingData.branchId && selectedService && (u.category === selectedService.category || u.category === 'all'))?.id
    || '';
  let slotInfo = slotsForBooking(schedules, bookingData.branchId, resolvedSpecialistId, bookingData.date, aptSettings);
  const takenSlots = new Set(bookedKeys);
  if (slotInfo.slots?.length) {
    slotInfo = {
      ...slotInfo,
      slots: slotInfo.slots.filter((t) => !takenSlots.has(slotKey(bookingData.branchId, resolvedSpecialistId || bookingData.specialistId, bookingData.date, t))),
    };
  }
  if ((preview || isDraft) && slotInfo.missing && bookingData.date) {
    const dayIdx = new Date(`${bookingData.date}T12:00:00`).getDay();
    if (dayIdx === 5 || dayIdx === 6) {
      slotInfo = { slots: [], closed: true, missing: false, dayName: dayIdx === 5 ? t('book.friday') : t('book.saturday') };
    } else {
      slotInfo = {
        slots: ['09:00 ص', '10:00 ص', '11:00 ص', '12:00 م', '01:00 م', '02:00 م', '03:00 م', '04:00 م'],
        closed: false,
        missing: false,
      };
    }
  }

  if (!clinic) {
    if (loading) return <div className="min-h-screen bg-white" />;
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-[#8a9199]" dir={dir}>
        {t('book.missing')}
      </div>
    );
  }

  if (!preview && !isDraft && !adminPreview && clinic.isActive === false) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FBF4F0] text-[#3A2A28] p-6 text-center" dir={dir}>
        <p className="font-display text-4xl mb-3">✦</p>
        <h1 className="text-2xl font-bold mb-2">العيادة متوقفة مؤقتاً</h1>
        <p className="text-sm opacity-70">الحجز غير متاح حالياً. تواصل مع العيادة لاحقاً.</p>
      </div>
    );
  }

  if (!preview && !isDraft && !adminPreview && clinic.websitePublished === false) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FBF4F0] text-[#3A2A28] p-6 text-center" dir={dir}>
        <p className="font-display text-4xl mb-3">✦</p>
        <h1 className="text-2xl font-bold mb-2">الموقع غير منشور</h1>
        <p className="text-sm opacity-70">هذه العيادة لم تنشر صفحتها العامة بعد.</p>
      </div>
    );
  }

  const themesOn = hasCap(clinic, 'websitePro', planConfig);
  const publicProducts = clinic.showProducts !== false ? products : [];
  const publicPosts = clinic.showBlog !== false ? posts : [];
  const resolved = resolvePublicTheme(clinic, templates, themesOn);
  const themeName = resolved.renderer;

  const pageClinic = {
    ...withPublicPolicies(clinic, aptSettings),
    storeTheme: themeName,
    showProducts: clinic.showProducts !== false,
    showBlog: clinic.showBlog !== false,
  };
  const bookingPolicies = publicPolicyList(clinic, aptSettings);
  const pageSections = clinicSections(clinic);

  const primaryColor = clinic.primaryColor && clinic.primaryColor !== '#C48B7A' ? clinic.primaryColor : (themeName === 'beauty' ? '#3B82F6' : '#C48B7A');
  const isDark = themeName === 'elegant';
  const cartTotal = cart.reduce((sum, item) => sum + (item.price * (item.qty || 1)), 0);
  const panelBg = isDark ? '#141210' : '#fff';
  const panelText = isDark ? '#F5EDE3' : '#3A2A28';

  return (
    <main className="relative" dir={dir}>
      <SectionRenderer
        sections={pageSections}
        clinic={pageClinic}
        services={services}
        products={publicProducts}
        branches={branches}
        posts={publicPosts}
        onOpenBooking={(opts) => openBooking(opts || {})}
        cart={cart}
        setCart={setCart}
        setShowCart={setShowCart}
        themeVariant={themeName}
      />

      {showCart && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-md flex items-center justify-center p-4 z-[100]" dir={dir}>
          <div className="rounded-[2rem] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]" style={{ backgroundColor: panelBg, color: panelText }}>
            <div className="p-6 border-b flex justify-between items-center" style={{ borderColor: `${primaryColor}33` }}>
              <h3 className="font-display text-2xl flex items-center gap-3">
                <span className="w-10 h-10 rounded-full text-white flex items-center justify-center" style={{ backgroundColor: primaryColor }}><FaShoppingBag size={14} /></span>
                {t('book.cart')}
              </h3>
              <button type="button" aria-label="إغلاق" onClick={() => { setShowCart(false); setCheckoutStep(1); }} className="w-10 h-10 rounded-full flex items-center justify-center opacity-60"><FaTimes /></button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              {checkoutStep === 1 && (
                cart.length === 0
                  ? <div className="text-center py-16 opacity-60"><p className="font-display text-3xl mb-2">{t('book.cartEmpty')}</p><p className="text-sm">{t('book.cartHint')}</p></div>
                  : (
                    <div className="space-y-4">
                      {cart.map((item) => (
                        <div key={item.id} className="flex items-center gap-4 p-3 rounded-2xl" style={{ backgroundColor: isDark ? '#1c1917' : '#FBF4F0' }}>
                          <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/10">
                            {item.imageUrl ? <img src={item.imageUrl} alt="" className="w-full h-full object-cover" /> : null}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold truncate">{item.title}</h4>
                            <p className="font-extrabold" style={{ color: primaryColor }}>{item.price} ₪</p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <button type="button" aria-label={`حذف ${item.title}`} onClick={() => setCart(cart.filter((c) => c.id !== item.id))} className="text-rose-400 p-1"><FaTrash size={12} /></button>
                            <div className="flex items-center gap-2">
                              <button type="button" aria-label={`زيادة كمية ${item.title}`} onClick={() => setCart(cart.map((c) => c.id === item.id ? { ...c, qty: (c.qty || 1) + 1 } : c))} className="w-7 h-7 rounded-full border flex items-center justify-center"><FaPlus size={8} /></button>
                              <span className="w-5 text-center text-sm">{item.qty || 1}</span>
                              <button type="button" aria-label={`تقليل كمية ${item.title}`} onClick={() => setCart(cart.map((c) => c.id === item.id ? { ...c, qty: Math.max(1, (c.qty || 1) - 1) } : c))} className="w-7 h-7 rounded-full border flex items-center justify-center"><FaMinus size={8} /></button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
              )}
              {checkoutStep === 2 && (
                <div className="space-y-4">
                  <h3 className="font-display text-2xl text-center">{t('book.delivery')}</h3>
                  <input type="text" placeholder={t('book.name')} value={orderData.name} onChange={(e) => setOrderData({ ...orderData, name: e.target.value })} className="w-full p-4 rounded-2xl outline-none border bg-transparent" />
                  <input type="tel" placeholder={t('book.phone')} value={orderData.phone} onChange={(e) => setOrderData({ ...orderData, phone: e.target.value })} className="w-full p-4 rounded-2xl outline-none border bg-transparent" dir="ltr" />
                  <textarea placeholder={t('book.address')} value={orderData.address} onChange={(e) => setOrderData({ ...orderData, address: e.target.value })} rows={3} className="w-full p-4 rounded-2xl outline-none border bg-transparent resize-none" />
                </div>
              )}
              {checkoutStep === 3 && (
                <div className="text-center py-12">
                  <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6" style={{ backgroundColor: `${primaryColor}22`, color: primaryColor }}><FaCheck className="text-3xl" /></div>
                  <h3 className="font-display text-3xl mb-2">{t('book.orderOk')}</h3>
                  <p className="opacity-70 mb-6 text-sm">{t('book.orderNote')}</p>
                  <button onClick={() => { setShowCart(false); setCheckoutStep(1); setOrderData({ name: '', phone: '', address: '' }); }} className="px-8 py-3 text-white rounded-full font-bold" style={{ backgroundColor: primaryColor }}>{t('book.shopMore')}</button>
                </div>
              )}
            </div>
            {checkoutStep !== 3 && cart.length > 0 && (
              <div className="p-6 border-t" style={{ borderColor: `${primaryColor}33` }}>
                <div className="flex justify-between mb-5">
                  <span>{t('book.total')}</span>
                  <span className="text-2xl font-extrabold" style={{ color: primaryColor }}>{cartTotal} ₪</span>
                </div>
                {checkoutStep === 1
                  ? <button onClick={() => setCheckoutStep(2)} className="w-full text-white py-4 rounded-full font-bold" style={{ backgroundColor: primaryColor }}>{t('book.continue')}</button>
                  : (
                    <div className="flex gap-3">
                      <button onClick={() => setCheckoutStep(1)} className="w-1/3 border py-4 rounded-full font-bold">{t('book.back')}</button>
                      <button onClick={handleCheckout} className="w-2/3 text-white py-4 rounded-full font-bold" style={{ backgroundColor: primaryColor }}>{t('book.confirm')}</button>
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {showBooking && (
        <BeautyBookingWizard
          clinicName={clinic.name}
          primaryColor={primaryColor}
          places={places}
          services={services}
          bookingData={bookingData}
          setBookingData={setBookingData}
          bookingStep={bookingStep}
          setBookingStep={setBookingStep}
          slotInfo={slotInfo}
          applyServiceToBooking={applyServiceToBooking}
          resolvedSpecialistId={resolvedSpecialistId}
          onSubmit={handleBookSubmit}
          onClose={() => setShowBooking(false)}
          isSuccess={isSuccess}
          policies={bookingPolicies}
          policyOk={policyOk}
          setPolicyOk={setPolicyOk}
          autoConfirm={aptSettings.autoConfirm}
          manageLink={manageLink}
          discountNotice={discountNotice}
          successDiscount={successDiscount}
        />
      )}
    </main>
  );
};

export default PublicBooking;
