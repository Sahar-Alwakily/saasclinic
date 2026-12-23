import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue, push, set, update } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { database, functions } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { toast, ToastContainer } from 'react-toastify';
import { Link } from 'react-router-dom';
import {
  FaWhatsapp, FaPause, FaPlay, FaStop, FaSync, FaBan, FaEllipsisV, FaCog, FaPlus, FaPaperPlane,
} from 'react-icons/fa';
import {
  mergeSettings, DEFAULT_WINBACK_SETTINGS, clinicCategories, buildJourneys, rankOpportunities,
  buildWinbackMessage, firstOpenSlots, waDigits, campaignMetrics, normalizePhone,
} from '../utils/winback';
import { occupiedKeys } from '../utils/appointmentOps';
import { deliverUtilityNotice } from '../utils/sendClinicWaReminder';
import { canUseWaMeFallback } from '../utils/waFallback';
import { FollowupMessageCard } from '../components/settings/WhatsAppRemindersPanel';

const field = 'w-full rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#059669]';
const card = 'rounded-3xl border border-[#E7F5EE] bg-white shadow-[0_2px_12px_rgba(5,150,105,0.06)]';
const primaryBtn = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3.5 py-2 text-[12px] font-bold text-white transition hover:bg-[#047857] sm:text-[12.5px]';
const pillActive = 'flex-1 whitespace-nowrap rounded-full bg-[#059669] px-2 py-2 text-[12px] font-bold text-white sm:flex-none sm:px-4';
const pillIdle = 'flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[12px] font-bold text-[#64748B] transition hover:text-[#047857] sm:flex-none sm:px-4';
const ghost = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#D1FAE5] bg-white px-3.5 py-2 text-[12px] font-bold text-[#334155] transition hover:border-[#059669] hover:text-[#047857] sm:text-[12.5px]';
const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]';
const chipGold = 'rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[10px] font-bold text-[#B45309]';
const chipMuted = 'rounded-full border border-[#E4EAEE] bg-[#F4F7F8] px-2.5 py-0.5 text-[10px] font-bold text-[#64748B]';
const chipRose = 'rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[10px] font-bold text-[#B91C1C]';

const MAIN_TABS = [
  { id: 'who', label: 'مين ما رجعوا؟' },
  { id: 'campaigns', label: 'الحملات' },
  { id: 'results', label: 'النتائج' },
];

const ADVANCED_SECTIONS = [
  { id: 'offers', label: 'العروض' },
  { id: 'auto', label: 'جهزي مسودة' },
];

function starsForChance(pct) {
  const n = pct >= 80 ? 5 : pct >= 60 ? 4 : pct >= 40 ? 3 : pct >= 20 ? 2 : 1;
  return '⭐'.repeat(n);
}

function journeyStatusBadge(j) {
  if (j.upcoming?.length) return { label: 'عندها موعد', accent: '#B45309', chip: chipGold };
  if (j.doNotContact) return { label: 'ما منبعتلها', accent: '#94A3B8', chip: chipMuted };
  if (j.holdout) return { label: 'للمقارنة بس', accent: '#94A3B8', chip: chipMuted };
  if (!j.eligible) return { label: 'وصلت حد الرسائل', accent: '#DC2626', chip: chipRose };
  return { label: 'جاهزة', accent: '#059669', chip: chipMint };
}

function campaignAccent(status) {
  if (status === 'active') return '#059669';
  if (status === 'review') return '#059669';
  if (status === 'paused') return '#B45309';
  return '#94A3B8';
}

function campaignStatusLabel(status) {
  if (status === 'review') return 'لسا ما انبعتت';
  if (status === 'active') return 'شغالة';
  if (status === 'paused') return 'واقفة شوي';
  if (status === 'stopped') return 'واقفة';
  return status || '—';
}

function channelLabel(ch) {
  if (ch === 'whatsapp') return 'واتساب';
  if (ch === 'sms') return 'رسالة نصية';
  if (ch === 'email') return 'بريد';
  return ch || 'واتساب';
}

function variantLabel(v) {
  return v === 'B' ? 'الرسالة الثانية' : 'الرسالة الأولى';
}

const Winback = () => {
  const { clinicPath, clinicId, clinicInfo } = useClinic();
  const [tab, setTab] = useState('who');
  const [customers, setCustomers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [settingsRaw, setSettingsRaw] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [messages, setMessages] = useState([]);
  const [offers, setOffers] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [optOuts, setOptOuts] = useState({});
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState({});
  const [draftName, setDraftName] = useState('حملة رجوع');
  const [draftChannel, setDraftChannel] = useState('whatsapp');
  const [draftOffer, setDraftOffer] = useState('');
  const [draftVariant, setDraftVariant] = useState(true);
  const [offerForm, setOfferForm] = useState({ title: '', discountType: 'percent', value: 10, expiresAt: '', serviceId: '' });
  const [settingsForm, setSettingsForm] = useState(DEFAULT_WINBACK_SETTINGS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedTab, setAdvancedTab] = useState('offers');
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const [msgMenuOpen, setMsgMenuOpen] = useState(null);
  const [sending, setSending] = useState(null); // { campaignId, done, total }

  const settings = useMemo(() => mergeSettings(settingsRaw), [settingsRaw]);

  useEffect(() => {
    if (!clinicPath) {
      setLoading(false);
      return undefined;
    }
    const fail = () => setLoading(false);
    const unsubs = [
      onValue(ref(database, clinicPath('customers')), (s) => {
        setCustomers(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
        setLoading(false);
      }, fail),
      onValue(ref(database, clinicPath('appointments')), (s) => setAppointments(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('services')), (s) => setServices(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('scheduleSettings')), (s) => setSchedules(s.val() || {}), fail),
      onValue(ref(database, clinicPath('winbackSettings')), (s) => {
        const val = s.val();
        setSettingsRaw(val);
        setSettingsForm(mergeSettings(val));
      }, fail),
      onValue(ref(database, clinicPath('winbackCampaigns')), (s) => setCampaigns(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('winbackMessages')), (s) => setMessages(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('winbackOffers')), (s) => setOffers(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('winbackInbox')), (s) => setInbox(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('winbackOptOuts')), (s) => setOptOuts(s.val() || {}), fail),
    ];
    return () => unsubs.forEach((u) => u());
  }, [clinicPath]);

  const journeys = useMemo(
    () => buildJourneys({ customers, appointments, services, settings, logs: messages, optOuts }),
    [customers, appointments, services, settings, messages, optOuts],
  );
  const lapsed = journeys.filter((j) => j.lapsed);
  const ranked = rankOpportunities(journeys);
  const freshSlots = () => firstOpenSlots(schedules, 3, occupiedKeys(appointments));

  useEffect(() => {
    if (!clinicPath || !campaigns.length) return;
    campaigns.filter((c) => c.status === 'active').forEach((c) => {
      const targets = new Set(c.targetIds || []);
      const converted = new Set(
        appointments
          .filter((a) => {
            const key = normalizePhone(a.phoneNumber);
            if (!targets.has(key)) return false;
            if (a.campaignId === c.id) return true;
            return (a.createdAt || 0) >= (c.launchedAt || 0) && ['pending', 'confirmed', 'completed'].includes(a.status);
          })
          .map((a) => normalizePhone(a.phoneNumber)),
      );
      messages
        .filter((m) => m.campaignId === c.id && m.status !== 'stopped' && converted.has(m.phoneKey || normalizePhone(m.phone)))
        .forEach((m) => {
          update(ref(database, clinicPath(`winbackMessages/${m.id}`)), { status: 'stopped', stoppedReason: 'booking', booked: true });
        });
      // usedBy is written server-side when the discount is actually applied.
    });
  }, [appointments, campaigns, messages, clinicPath]);

  const toggleSelect = (phoneKey) => setSelected((prev) => ({ ...prev, [phoneKey]: !prev[phoneKey] }));
  const selectedJourneys = ranked.filter((j) => selected[j.phoneKey]);

  const contactWhatsApp = (journey) => {
    if (journey.doNotContact) return toast.info('هي طلبت ما نبعتلها');
    const digits = waDigits(journey.phone);
    if (!digits) return toast.error('ما في رقم واتساب');
    const clinic = clinicInfo?.name || 'العيادة';
    const text = `مرحبا ${journey.displayName}، معكِ ${clinic}. مرّ وقت على آخر زيارة، وحابين نحجزلكِ موعد لما يناسبك.`;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const bulkWhatsAppReady = () => {
    // No tab spam: bulk goes through a campaign queue (template or awaiting_manual).
    if (!ranked.length) return toast.info('ما في زبونات جاهزات اليوم');
    prepareCampaignTargets();
    setShowNewCampaign(true);
    setTab('campaigns');
    toast.info('جهزنا الجاهزات — احفظي الحملة واضغطي «ابعتي هسا»');
  };

  const prepareCampaignTargets = () => {
    const next = {};
    ranked.filter((j) => j.eligible).forEach((j) => { next[j.phoneKey] = true; });
    setSelected(next);
  };

  const saveSettings = async () => {
    await set(ref(database, clinicPath('winbackSettings')), settingsForm);
    toast.success('تسجلت القواعد');
  };

  const saveOffer = async (e) => {
    e.preventDefault();
    if (!offerForm.title) return toast.error('اكتبي اسم العرض');
    const offerValue = Number(offerForm.value);
    if (offerForm.discountType === 'percent' && !(offerValue >= 1 && offerValue <= 100)) {
      return toast.error('نسبة الخصم لازم تكون بين 1 و100');
    }
    if (offerForm.discountType === 'amount' && !(offerValue > 0)) {
      return toast.error('قيمة الخصم لازم تكون أكبر من صفر');
    }
    if (offerForm.expiresAt && new Date(`${offerForm.expiresAt}T23:59:59`) < new Date()) {
      return toast.error('تاريخ انتهاء العرض مرق');
    }
    const r = push(ref(database, clinicPath('winbackOffers')));
    await set(r, {
      ...offerForm,
      value: Number(offerForm.value || 0),
      usedBy: {},
      createdAt: Date.now(),
    });
    toast.success('انعمل العرض — ناطر موافقة');
    setOfferForm({ title: '', discountType: 'percent', value: 10, expiresAt: '', serviceId: '' });
  };

  const approveOffer = async (offer) => {
    try {
      const fn = httpsCallable(functions, 'approveWinbackOffer');
      const res = await fn({ clinicId, offerId: offer.id });
      if (res.data?.ok) toast.success(res.data.alreadyApproved ? 'العرض موافق عليه أصلاً' : 'توافق عالعرض');
    } catch (err) {
      toast.error(err.message || 'ما توافق عالعرض، جربي كمان');
    }
  };

  const createCampaign = async (status = 'review') => {
    const targets = (selectedJourneys.length ? selectedJourneys : ranked).filter((j) => j.eligible);
    if (!targets.length) return toast.error('ما في زبونات جاهزات بالقائمة');
    const holdout = lapsed.filter((j) => j.holdout && !j.doNotContact).map((j) => j.phoneKey);
    const r = push(ref(database, clinicPath('winbackCampaigns')));
    await set(r, {
      name: draftName,
      status,
      channel: draftChannel,
      offerId: draftOffer || '',
      abTest: !!draftVariant,
      targetIds: targets.map((j) => j.phoneKey),
      holdoutIds: holdout,
      createdAt: Date.now(),
    });
    const nextSel = {};
    targets.forEach((j) => { nextSel[j.phoneKey] = true; });
    setSelected(nextSel);
    toast.success(status === 'review' ? 'انعملت الحملة، شوفيها قبل الإرسال' : 'تسجلت');
    setShowNewCampaign(false);
    setTab('campaigns');
  };

  const launchCampaign = async (campaign) => {
    const offer = offers.find((o) => o.id === campaign.offerId);
    if (offer && (!offer.adminApproved || (offer.expiresAt && new Date(`${offer.expiresAt}T23:59:59`) < new Date()))) {
      toast.error('العرض مو جاهز أو لسا ما توافق عليه');
      return null;
    }
    const targets = journeys.filter((j) => (campaign.targetIds || []).includes(j.phoneKey));
    // Duplicate-queue guard: never queue the same phone twice for one campaign.
    const alreadyQueued = new Set(
      messages.filter((m) => m.campaignId === campaign.id).map((m) => m.phoneKey || normalizePhone(m.phone)),
    );
    const fresh = targets.filter((j) => !alreadyQueued.has(j.phoneKey));
    const now = Date.now();
    const currentSlots = freshSlots();
    const created = [];
    for (let idx = 0; idx < fresh.length; idx += 1) {
      const j = fresh[idx];
      const variant = campaign.abTest && idx % 2 === 1 ? 'B' : 'A';
      const built = buildWinbackMessage({
        clinicName: clinicInfo?.name,
        clinicId,
        campaignId: campaign.id,
        journey: j,
        offer,
        slots: currentSlots,
        services,
        origin: window.location.origin,
        variant,
      });
      const msgRef = push(ref(database, clinicPath('winbackMessages')));
      const row = {
        campaignId: campaign.id,
        customerId: j.customerId || '',
        phone: j.phone,
        phoneKey: j.phoneKey,
        name: j.displayName,
        channel: campaign.channel || 'whatsapp',
        status: 'queued',
        variant,
        body: built.body,
        bookUrl: built.bookUrl,
        var3: built.var3,
        serviceTitle: built.serviceTitle,
        offerId: offer?.id || '',
        discountLabel: built.discountLabel,
        slots: currentSlots,
        attempt: 0,
        createdAt: now,
      };
      // eslint-disable-next-line no-await-in-loop
      await set(msgRef, row);
      created.push({ id: msgRef.key, ...row });
    }
    if (campaign.status !== 'active') {
      await update(ref(database, clinicPath(`winbackCampaigns/${campaign.id}`)), { status: 'active', launchedAt: now });
    }
    return created;
  };

  // Returns: 'sent' | 'manual' | 'optout' | 'blocked' | 'failed' | 'skipped'
  const sendMessage = async (msg, { quiet = false } = {}) => {
    const campaign = campaigns.find((c) => c.id === msg.campaignId);
    if (campaign && ['stopped', 'paused'].includes(campaign.status)) {
      if (!quiet) toast.error('الحملة واقفة');
      return 'blocked';
    }
    const journey = journeys.find((j) => j.phoneKey === msg.phoneKey);
    if (journey?.doNotContact || journey?.winbackOptOut) {
      await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { status: 'stopped', stoppedReason: 'opt-out' });
      if (!quiet) toast.info('وقفنا الإرسال: هي طلبت ما نبعتلها');
      return 'optout';
    }
    if (['sent', 'delivered', 'read'].includes(msg.status) && !msg.forceReminder) {
      if (!quiet) toast.info('انبعتت قبل — ما منكررها');
      return 'skipped';
    }
    const ch = msg.channel || 'whatsapp';
    if (ch !== 'whatsapp' || !settings.channels.whatsapp) {
      await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { status: 'failed', lastError: 'channel-disabled', attempt: (msg.attempt || 0) + 1, nextRetryAt: Date.now() + 3600000 });
      if (!quiet) toast.error('هالطريقة مو شغالة');
      return 'failed';
    }
    // Recompute open slots at send time so we never offer a taken slot.
    let { body, var3, bookUrl } = msg;
    if (journey && campaign) {
      const offer = offers.find((o) => o.id === (msg.offerId || campaign.offerId));
      const currentSlots = freshSlots();
      const built = buildWinbackMessage({
        clinicName: clinicInfo?.name,
        clinicId,
        campaignId: campaign.id,
        journey,
        offer,
        slots: currentSlots,
        services,
        origin: window.location.origin,
        variant: msg.variant || 'A',
      });
      body = built.body;
      var3 = built.var3;
      bookUrl = built.bookUrl;
      await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), {
        body, var3, bookUrl, slots: currentSlots, discountLabel: built.discountLabel,
      });
    }
    const attempt = (msg.attempt || 0) + 1;
    // Winback template (MARKETING) when approved; until then the full manual
    // body waits in awaiting_manual instead of opening tabs.
    const notice = await deliverUtilityNotice({
      clinicId,
      eventId: 'winback',
      toPhone: msg.phone,
      idempotencyKey: `${msg.id}-a${attempt}`,
      vars: {
        1: msg.name || 'زبونتنا',
        2: clinicInfo?.name || 'العيادة',
        3: var3 || msg.serviceTitle || 'زيارة سابقة',
        4: bookUrl || `${window.location.origin}/book/${clinicId}?wb=${msg.campaignId}`,
      },
    });
    if (notice.skipped === 'opt_out') {
      await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { status: 'stopped', stoppedReason: 'opt-out', attempt });
      if (!quiet) toast.info('وقفنا الإرسال: هي طلبت ما نبعتلها');
      return 'optout';
    }
    if (!notice.ok) {
      const manual = canUseWaMeFallback(notice)
        || ['template_not_approved', 'pending_approval'].includes(notice.skipped);
      await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), {
        status: manual ? 'awaiting_manual' : 'blocked',
        ...(manual && msg.forceReminder ? { reminderPending: true } : {}),
        lastError: notice.error || notice.skipped || 'provider_unavailable',
        attempt,
      });
      if (!quiet) {
        toast.info(manual
          ? 'القالب لسا ما توافق عليه — الرسالة جاهزة للإرسال اليدوي من القائمة'
          : 'ما انبعتت الرسالة — شوفي موافقتها');
      }
      return manual ? 'manual' : 'blocked';
    }
    await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { status: 'sent', sentAt: Date.now(), attempt, channelResult: 'template' });
    if (!quiet) toast.success('انبعتت رسالة الرجوع');
    return 'sent';
  };

  const sendAllQueued = async (campaign, queue) => {
    const list = (queue || messages.filter(
      (m) => m.campaignId === campaign.id && ['queued', 'failed'].includes(m.status),
    ));
    if (!list.length) {
      toast.info('ما في رسائل ناطرة بهالحملة');
      return;
    }
    const summary = { sent: 0, manual: 0, optout: 0, blocked: 0, failed: 0, skipped: 0 };
    setSending({ campaignId: campaign.id, done: 0, total: list.length });
    try {
      for (let i = 0; i < list.length; i += 1) {
        // Sequential on purpose: one provider call at a time, clear progress.
        // eslint-disable-next-line no-await-in-loop
        const result = await sendMessage(list[i], { quiet: true });
        summary[result] = (summary[result] || 0) + 1;
        setSending({ campaignId: campaign.id, done: i + 1, total: list.length });
      }
    } finally {
      setSending(null);
    }
    const parts = [
      summary.sent ? `انبعتت ${summary.sent}` : '',
      summary.manual ? `يدوي ${summary.manual}` : '',
      summary.optout ? `وقف رسائل ${summary.optout}` : '',
      summary.blocked ? `ما انبعتت ${summary.blocked}` : '',
      summary.failed ? `فشلت ${summary.failed}` : '',
    ].filter(Boolean);
    toast.success(parts.length ? parts.join(' · ') : 'خلصنا');
  };

  const launchAndSend = async (campaign) => {
    if (sending) return;
    const created = await launchCampaign(campaign);
    if (created == null) return;
    const queue = [
      ...messages.filter((m) => m.campaignId === campaign.id && ['queued', 'failed'].includes(m.status)),
      ...created,
    ];
    if (!queue.length) {
      toast.info('الحملة شغالة، وما في رسائل جديدة');
      return;
    }
    await sendAllQueued({ ...campaign, status: 'active' }, queue);
  };

  const confirmManual = async (msg) => {
    if (msg.status !== 'awaiting_manual') return;
    const now = Date.now();
    await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), {
      status: 'sent',
      sentAt: now,
      manualConfirmedAt: now,
      ...(msg.reminderPending ? { reminderSent: true, reminderSentAt: now, reminderPending: false } : {}),
    });
    toast.success('تسجّلت الرسالة مبعوتة');
  };

  const retryFailed = async (msg) => {
    if (msg.status !== 'failed') return;
    if (['sent', 'delivered', 'read'].includes(msg.status)) return;
    await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { status: 'queued' });
    await sendMessage({ ...msg, status: 'queued' });
  };

  const markStatus = (msg, status) => update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { status, [`${status}At`]: Date.now() });

  const sendReminder = async (msg) => {
    if (!settings.reminderEnabled) return toast.info('التذكير الثاني مو شغال بالقواعد');
    if (msg.reminderSent) return toast.info('انبعت تذكير قبل');
    if (msg.reminderPending) return toast.info('التذكير ناطر تأكيد إرسالك بواتساب');
    const launched = campaigns.find((c) => c.id === msg.campaignId)?.launchedAt || msg.sentAt || 0;
    const wait = Number(settings.reminderAfterDays || 3) * 86400000;
    if (Date.now() - launched < wait) return toast.info('لسا ما مرق وقت التذكير');
    if (msg.booked || msg.stoppedReason) return;
    const result = await sendMessage({ ...msg, forceReminder: true, status: 'queued' });
    if (result === 'sent') {
      await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { reminderSent: true, reminderSentAt: Date.now() });
    }
    // يدوي: reminderSent بتتسجل بس لما تأكدي الإرسال (confirmManual). محظور/متخطى: ما بتتسجل.
  };

  const stopCampaign = async (id) => {
    await update(ref(database, clinicPath(`winbackCampaigns/${id}`)), { status: 'stopped', stoppedAt: Date.now() });
    const open = messages.filter((m) => m.campaignId === id && ['queued', 'failed'].includes(m.status));
    await Promise.all(open.map((m) => update(ref(database, clinicPath(`winbackMessages/${m.id}`)), { status: 'stopped', stoppedReason: 'campaign-stopped' })));
    toast.success('وقفت الحملة');
  };

  const handoff = async (msg) => {
    const r = push(ref(database, clinicPath('winbackInbox')));
    await set(r, { messageId: msg.id, name: msg.name, phone: msg.phone, body: msg.body, createdAt: Date.now(), status: 'open' });
    await update(ref(database, clinicPath(`winbackMessages/${msg.id}`)), { replied: true, handedOff: true });
    toast.success('راحت للموظفة');
  };

  const optOut = async (journey) => {
    await set(ref(database, clinicPath(`winbackOptOuts/${journey.phoneKey}`)), { at: Date.now(), phone: journey.phone, name: journey.displayName });
    if (journey.customerId) {
      await update(ref(database, clinicPath(`customers/${journey.customerId}`)), { winbackOptOut: true, doNotContact: true, optOutAt: Date.now() });
    }
    toast.success('وقفنا رسائلها');
  };

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E4EAEE] border-t-[#059669]" /></div>;
  }

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const returnedThisMonth = appointments.filter((a) => (a.createdAt || 0) >= monthStart && a.campaignId).length;

  const whoKpis = [
    { label: 'غابوا', value: String(lapsed.length), note: 'ما إجوا من فترة', accent: '#B45309' },
    { label: 'جاهزات', value: String(ranked.length), note: 'بينبعتلهم اليوم', accent: '#059669' },
    { label: 'رجعوا', value: String(returnedThisMonth), note: 'حجزوا هالشهر', accent: '#059669' },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 text-[#0F172A]" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-bold text-[#047857]">غابوا {lapsed.length}</span>
        <button type="button" onClick={() => setAdvancedOpen(true)} className={ghost}>
          <FaCog className="text-[12px] text-[#059669]" />
          إعدادات
        </button>
      </header>

      <div className="flex gap-1 rounded-full border border-[#E7F5EE] bg-white p-1 shadow-[0_2px_12px_rgba(5,150,105,0.06)] sm:inline-flex">
        {MAIN_TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} className={tab === t.id ? pillActive : pillIdle}>{t.label}</button>
        ))}
      </div>

      {tab === 'who' && (
        <div className="space-y-4">
          <section aria-label="ملخص سريع" className="grid grid-cols-3 gap-2">
            {whoKpis.map((k) => (
              <div key={k.label} className={`${card} px-3 py-3`}>
                <p className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold text-[#64748B]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />
                  {k.label}
                </p>
                <p className="mt-1.5 text-[22px] font-extrabold leading-none tabular-nums">{k.value}</p>
                <p className="mt-1.5 hidden text-[11px] text-[#94A3B8] sm:block">{k.note}</p>
              </div>
            ))}
          </section>

          <FollowupMessageCard />

          <div className="flex flex-nowrap gap-2">
            <button type="button" onClick={bulkWhatsAppReady} className={primaryBtn}>
              <FaWhatsapp /> ابعتي للجاهزات
            </button>
            <button
              type="button"
              onClick={() => { prepareCampaignTargets(); setShowNewCampaign(true); setTab('campaigns'); }}
              className={ghost}
            >
              جهزي حملة
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-bold text-[#334155]">
              زبونات غابوا <span className="font-medium text-[#94A3B8]">{lapsed.length}</span>
            </p>
            {lapsed.length === 0 && (
              <div className={`${card} p-8 text-center text-[13px] text-[#64748B]`}>
                ما في زبونات غابوا هسا.
              </div>
            )}
            {lapsed.map((j) => {
              const st = journeyStatusBadge(j);
              const initials = String(j.displayName || '?').trim().charAt(0);
              return (
                <article key={j.phoneKey} className={`${card} px-3.5 py-3.5`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[13px] font-extrabold text-[#047857]">{initials}</span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[13px] font-bold text-[#0F172A]">{j.displayName}</h3>
                          <span className={st.chip}>{st.label}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#64748B]" dir="ltr">{j.phone}</p>
                        {j.customerId && (
                          <Link className="mt-1 inline-block text-[11px] font-bold text-[#047857] hover:underline" to={`/customers/${j.customerId}`}>افتحي ملفها</Link>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button type="button" onClick={() => contactWhatsApp(j)} className={ghost}>
                        <FaWhatsapp className="text-[#059669]" /> واتساب
                      </button>
                      <button type="button" onClick={() => optOut(j)} className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 text-[11.5px] font-bold text-[#B91C1C]">
                        <FaBan className="text-[10px]" /> وقفي رسائلها
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-[#F0FDF9] px-3 py-2">
                      <p className="text-[11px] text-[#94A3B8]">آخر زيارة</p>
                      <p className="mt-0.5 text-[13px] font-bold text-[#334155]">من {j.daysSince} يوم</p>
                    </div>
                    <div className="rounded-2xl bg-[#F0FDF9] px-3 py-2">
                      <p className="text-[11px] text-[#94A3B8]">آخر خدمة</p>
                      <p className="mt-0.5 text-[13px] font-bold text-[#334155]">{j.lastService || '—'}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {ranked.length > 0 && (
            <div className={`${card} p-4`}>
              <h3 className="text-[15px] font-bold text-[#0F172A]">ابعتي لهدول اليوم</h3>
              <p className="mt-1 text-[12px] text-[#64748B]">الأقرب يرجعوا أول.</p>
              <ul className="mt-3 space-y-2">
                {ranked.map((j) => (
                  <li key={j.phoneKey} className="rounded-2xl bg-[#F0FDF9] px-3.5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-bold">{j.displayName}</p>
                        <p className="text-[11px] text-[#64748B]">
                          غايبة {j.daysSince} يوم · فرصة ترجع <span className="text-[12px]">{starsForChance(j.returnChance)}</span>
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => contactWhatsApp(j)} className={ghost}><FaWhatsapp className="text-[#059669]" /> واتساب</button>
                        <button type="button" onClick={() => optOut(j)} className="whitespace-nowrap text-[11px] font-bold text-[#B91C1C]">وقفي رسائلها</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === 'campaigns' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-[#334155]">حملاتك</p>
            <button
              type="button"
              onClick={() => { setShowNewCampaign((v) => !v); if (!showNewCampaign) prepareCampaignTargets(); }}
              className={primaryBtn}
            >
              <FaPlus className="text-[11px]" /> حملة جديدة
            </button>
          </div>

          {showNewCampaign && (
            <div className={`${card} space-y-3 p-4`}>
              <h3 className="text-[15px] font-bold text-[#0F172A]">حملة جديدة</h3>
              <label className="block text-[12px] font-bold text-[#64748B]">
                اسم الحملة
                <input value={draftName} onChange={(e) => setDraftName(e.target.value)} className={`${field} mt-1`} />
              </label>
              <label className="block text-[12px] font-bold text-[#64748B]">
                كيف تبعتي
                <select value={draftChannel} onChange={(e) => setDraftChannel(e.target.value)} className={`${field} mt-1`}>
                  <option value="whatsapp">واتساب</option>
                  {settings.channels.sms && <option value="sms">رسالة نصية</option>}
                  {settings.channels.email && <option value="email">بريد</option>}
                </select>
              </label>
              <label className="block text-[12px] font-bold text-[#64748B]">
                عرض معها
                <select value={draftOffer} onChange={(e) => setDraftOffer(e.target.value)} className={`${field} mt-1`}>
                  <option value="">بدون عرض</option>
                  {offers.filter((o) => o.adminApproved).map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-[12.5px]">
                <input type="checkbox" checked={draftVariant} onChange={(e) => setDraftVariant(e.target.checked)} />
                جربي رسالتين وشوفي أي وحدة أحسن
              </label>
              <button type="button" onClick={() => createCampaign('review')} className={primaryBtn}>احفظي الحملة</button>
            </div>
          )}

          {campaigns.length === 0 && !showNewCampaign && (
            <div className={`${card} p-8 text-center text-[13px] text-[#64748B]`}>
              ما في حملات بعد. اضغطي «حملة جديدة».
            </div>
          )}

          {campaigns.map((c) => {
            const campMsgs = messages.filter((m) => m.campaignId === c.id);
            const accent = campaignAccent(c.status);
            return (
              <article key={c.id} className={`${card} p-4`}>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-bold text-[#0F172A]">{c.name}</h3>
                      <span className={c.status === 'active' ? chipMint : c.status === 'review' ? chipMint : chipGold}>{campaignStatusLabel(c.status)}</span>
                    </div>
                    <p className="mt-1 text-[12px] text-[#64748B]">
                      {channelLabel(c.channel)} · رح نبعتلهم {(c.targetIds || []).length}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {c.status === 'review' && (
                      <button
                        type="button"
                        disabled={Boolean(sending)}
                        onClick={() => launchAndSend(c)}
                        className={`${primaryBtn} disabled:opacity-50`}
                      >
                        <FaPaperPlane className="text-[10px]" />
                        {sending?.campaignId === c.id ? `عم نبعت ${sending.done}/${sending.total}…` : 'ابعتي هسا'}
                      </button>
                    )}
                    {c.status === 'active' && campMsgs.some((m) => ['queued', 'failed'].includes(m.status)) && (
                      <button
                        type="button"
                        disabled={Boolean(sending)}
                        onClick={() => sendAllQueued(c)}
                        className={`${primaryBtn} disabled:opacity-50`}
                      >
                        <FaPaperPlane className="text-[10px]" />
                        {sending?.campaignId === c.id
                          ? `عم نبعت ${sending.done}/${sending.total}…`
                          : `ابعتي الباقي (${campMsgs.filter((m) => ['queued', 'failed'].includes(m.status)).length})`}
                      </button>
                    )}
                    {c.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => update(ref(database, clinicPath(`winbackCampaigns/${c.id}`)), { status: 'paused' })}
                        className={ghost}
                      >
                        <FaPause className="text-[10px]" /> وقفيها شوي
                      </button>
                    )}
                    {c.status === 'paused' && (
                      <button
                        type="button"
                        onClick={() => update(ref(database, clinicPath(`winbackCampaigns/${c.id}`)), { status: 'active' })}
                        className={primaryBtn}
                      >
                        <FaPlay className="text-[10px]" /> كملي
                      </button>
                    )}
                    {c.status !== 'stopped' && (
                      <button type="button" onClick={() => stopCampaign(c.id)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] font-bold text-[#B91C1C]">
                        <FaStop className="text-[10px]" /> وقفيها خالص
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  {campMsgs.map((m) => (
                    <MessageRow
                      key={m.id}
                      msg={m}
                      msgMenuOpen={msgMenuOpen}
                      setMsgMenuOpen={setMsgMenuOpen}
                      sendMessage={sendMessage}
                      retryFailed={retryFailed}
                      markStatus={markStatus}
                      sendReminder={sendReminder}
                      confirmManual={confirmManual}
                      handoff={handoff}
                    />
                  ))}
                </div>
              </article>
            );
          })}

          {inbox.filter((i) => i.status === 'open').length > 0 && (
            <div className={`${card} p-4`}>
              <h3 className="text-[15px] font-bold text-[#0F172A]">بدها رد من الموظفة</h3>
              {inbox.filter((i) => i.status === 'open').map((i) => (
                <div key={i.id} className="flex justify-between py-2 text-[13px]">
                  <span>{i.name} — {i.phone}</span>
                  <button type="button" onClick={() => update(ref(database, clinicPath(`winbackInbox/${i.id}`)), { status: 'done' })} className="rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold text-[#047857]">خلصت</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'results' && (
        <ResultsPanel campaigns={campaigns} messages={messages} appointments={appointments} journeys={journeys} offers={offers} />
      )}

      {advancedOpen && (
        <AdvancedModal
          onClose={() => setAdvancedOpen(false)}
          advancedTab={advancedTab}
          setAdvancedTab={setAdvancedTab}
          offerForm={offerForm}
          setOfferForm={setOfferForm}
          saveOffer={saveOffer}
          approveOffer={approveOffer}
          offers={offers}
          campaigns={campaigns}
          services={services}
          settingsForm={settingsForm}
          setSettingsForm={setSettingsForm}
          saveSettings={saveSettings}
          settings={settings}
          ranked={ranked}
          setSelected={setSelected}
          setTab={setTab}
          setAdvancedOpen={setAdvancedOpen}
        />
      )}
    </div>
  );
};

function MessageRow({
  msg, msgMenuOpen, setMsgMenuOpen, sendMessage, retryFailed, markStatus, sendReminder, confirmManual, handoff,
}) {
  return (
    <div className="rounded-2xl bg-[#F0FDF9] p-3 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-[#0F172A]">{msg.name}</p>
          <p className="text-[11px] text-[#64748B]">
            {variantLabel(msg.variant)}
            {msg.status === 'awaiting_manual' && ' · ناطرة إرسال يدوي'}
            {msg.status === 'blocked' && ' · ما انبعتت'}
            {msg.status === 'stopped' && ' · وقفت'}
            {msg.status === 'sent' && ' · انبعتت'}
            {msg.discountLabel ? ` · ${msg.discountLabel}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {msg.status === 'queued' && (
            <button type="button" onClick={() => sendMessage(msg)} className={primaryBtn}>
              <FaPaperPlane className="text-[10px]" /> ابعتي
            </button>
          )}
          {msg.status === 'awaiting_manual' && (
            <>
              <button
                type="button"
                onClick={() => window.open(`https://wa.me/${waDigits(msg.phone)}?text=${encodeURIComponent(msg.body || '')}`, '_blank', 'noopener,noreferrer')}
                className={primaryBtn}
              >
                <FaWhatsapp className="text-[10px]" /> ابعتي يدوي
              </button>
              <button type="button" onClick={() => markStatus(msg, 'sent')} className={ghost}>انبعتت</button>
            </>
          )}
          {msg.status === 'failed' && (
            <button type="button" onClick={() => retryFailed(msg)} className={ghost}>
              <FaSync className="text-[10px]" /> جربي كمان
            </button>
          )}
          {msg.status === 'awaiting_manual' && (
            <button type="button" onClick={() => confirmManual(msg)} className={primaryBtn}>بعتّها بواتساب، أكّدي</button>
          )}
          {msg.status === 'sent' && (
            <>
              <button type="button" onClick={() => markStatus(msg, 'delivered')} className={ghost}>وصلت</button>
              <button type="button" onClick={() => markStatus(msg, 'read')} className={ghost}>قرأتها</button>
            </>
          )}
          <div className="relative">
            <button
              type="button"
              aria-label="خيارات إضافية"
              onClick={() => setMsgMenuOpen(msgMenuOpen === msg.id ? null : msg.id)}
              className="rounded-full border border-[#D1FAE5] bg-white px-2.5 py-2 text-[#64748B]"
            >
              <FaEllipsisV />
            </button>
            {msgMenuOpen === msg.id && (
              <div className="absolute end-0 z-10 mt-1 min-w-[160px] rounded-2xl border border-[#E7F5EE] bg-white p-1 shadow-lg">
                {msg.status === 'sent' && (
                  <button type="button" onClick={() => { sendReminder(msg); setMsgMenuOpen(null); }} className="block w-full rounded px-3 py-2 text-right text-[12px] font-bold hover:bg-[#F8FBFC]">ذكريها كمان</button>
                )}
                <button type="button" onClick={() => { handoff(msg); setMsgMenuOpen(null); }} className="block w-full rounded px-3 py-2 text-right text-[12px] font-bold hover:bg-[#F8FBFC]">خلي الموظفة ترد</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdvancedModal({
  onClose, advancedTab, setAdvancedTab, offerForm, setOfferForm, saveOffer, approveOffer, offers, campaigns, services,
  settingsForm, setSettingsForm, saveSettings, settings, ranked, setSelected, setTab, setAdvancedOpen,
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" dir="rtl" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="flex max-h-[min(92vh,900px)] w-full max-w-[1360px] flex-col overflow-hidden rounded-3xl border border-[#E7F5EE] bg-[#F6FBF8] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E4EAEE] bg-white px-5 py-4">
          <div>
            <p className="text-[11px] font-bold tracking-wide text-[#94A3B8]">زبونات غابوا</p>
            <h2 className="mt-1 text-[20px] font-extrabold tracking-tight text-[#0F172A]">إعدادات</h2>
            <p className="mt-1 text-[12px] text-[#64748B]">العروض وقواعد الإرسال.</p>
          </div>
          <button type="button" onClick={onClose} className={ghost}>إغلاق</button>
        </header>
        <div className="flex gap-1 border-b border-[#E7F5EE] bg-white px-4 py-2">
          {ADVANCED_SECTIONS.map((s) => (
            <button key={s.id} type="button" onClick={() => setAdvancedTab(s.id)} className={advancedTab === s.id ? pillActive : pillIdle}>{s.label}</button>
          ))}
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
        {advancedTab === 'offers' && (
          <div className="grid gap-4 md:grid-cols-2">
            <form onSubmit={saveOffer} className={`${card} space-y-3 p-4`}>
              <h3 className="text-[15px] font-bold text-[#0F172A]">عرض رجوع</h3>
              <input value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })} placeholder="اسم العرض" className={field} />
              <div className="flex gap-2">
                <select value={offerForm.discountType} onChange={(e) => setOfferForm({ ...offerForm, discountType: e.target.value })} className={`flex-1 ${field}`}>
                  <option value="percent">نسبة خصم</option>
                  <option value="amount">قيمة ثابتة ₪</option>
                </select>
                <input type="number" value={offerForm.value} onChange={(e) => setOfferForm({ ...offerForm, value: e.target.value })} className="w-28 rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3 py-2.5 text-[13px]" />
              </div>
              <input type="date" value={offerForm.expiresAt} onChange={(e) => setOfferForm({ ...offerForm, expiresAt: e.target.value })} className={field} />
              <select value={offerForm.serviceId} onChange={(e) => setOfferForm({ ...offerForm, serviceId: e.target.value })} className={field}>
                <option value="">كل الخدمات</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
              </select>
              <p className="text-xs text-[#B45309]">العرض بينحفظ ناطر موافقة. ما تكتبي وعود علاج، بس خصم على جلسة وبيخلص بتاريخه.</p>
              <button type="submit" className={`w-full ${primaryBtn} justify-center py-2.5`}>احفظي العرض</button>
            </form>
            <div className="space-y-3">
              {offers.map((o) => {
                const used = Object.keys(o.usedBy || {}).length;
                const camp = campaigns.filter((c) => c.offerId === o.id);
                return (
                  <div key={o.id} className={`${card} p-4`}>
                    <p className="font-bold">{o.title}</p>
                    <p className="text-xs text-[#64748B]">بيخلص {o.expiresAt || '—'} · استعملوه {used} · حملات {camp.length}</p>
                    {o.adminApproved ? (
                      <p className={`mt-2 text-[11px] font-bold text-[#047857]`}>موافق عليه {o.approvedAt ? `في ${new Date(o.approvedAt).toLocaleDateString('ar')}` : ''}</p>
                    ) : (
                      <button type="button" onClick={() => approveOffer(o)} className={`mt-2 ${ghost} text-[11px]`}>وافقي عالعرض</button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {advancedTab === 'auto' && (
          <div className={`${card} max-w-2xl space-y-4 p-5`}>
            <h3 className="text-[15px] font-bold text-[#0F172A]">قواعد الإرسال</h3>
            <label className="text-[13px] font-bold text-[#64748B]">كم يوم بدون زيارة نعتبرها غايبة
              <input type="number" value={settingsForm.defaultLapseDays} onChange={(e) => setSettingsForm({ ...settingsForm, defaultLapseDays: Number(e.target.value) })} className={`${field} mt-1`} />
            </label>
            {clinicCategories(services).length ? clinicCategories(services).map(({ id: cat, label }) => (
              <label key={cat} className="block text-[13px] font-bold text-[#64748B]">غياب {label}
                <input type="number" value={settingsForm.lapseByCategory?.[cat] ?? DEFAULT_WINBACK_SETTINGS.lapseByCategory[cat] ?? settingsForm.defaultLapseDays} onChange={(e) => setSettingsForm({ ...settingsForm, lapseByCategory: { ...settingsForm.lapseByCategory, [cat]: Number(e.target.value) } })} className={`${field} mt-1`} />
              </label>
            )) : <p className="text-[13px] text-[#64748B]">ما في خدمات بعد، بينحسب الغياب العام اللي فوق. ضيفي خدمات وبتبين أنواعها هون.</p>}
            <div className="flex flex-wrap gap-3 text-sm">
              {['whatsapp', 'sms', 'email'].map((ch) => (
                <label key={ch} className="flex items-center gap-1">
                  <input type="checkbox" checked={!!settingsForm.channels?.[ch]} onChange={(e) => setSettingsForm({ ...settingsForm, channels: { ...settingsForm.channels, [ch]: e.target.checked } })} />
                  {channelLabel(ch)}
                </label>
              ))}
            </div>
            <label className="flex flex-wrap items-center gap-2 text-sm">
              <input type="checkbox" checked={!!settingsForm.reminderEnabled} onChange={(e) => setSettingsForm({ ...settingsForm, reminderEnabled: e.target.checked })} />
              تذكير واحد بعد أيام
              <input type="number" className="w-20 rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] p-2" value={settingsForm.reminderAfterDays} onChange={(e) => setSettingsForm({ ...settingsForm, reminderAfterDays: Number(e.target.value) })} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">أقل أيام بين الرسائل<input type="number" value={settingsForm.contactCapDays} onChange={(e) => setSettingsForm({ ...settingsForm, contactCapDays: Number(e.target.value) })} className={`${field} mt-1`} /></label>
              <label className="text-sm">أكثر رسائل بالشهر<input type="number" value={settingsForm.contactCapPerMonth} onChange={(e) => setSettingsForm({ ...settingsForm, contactCapPerMonth: Number(e.target.value) })} className={`${field} mt-1`} /></label>
              <label className="text-sm">ما منبعتلهم للمقارنة %<input type="number" value={settingsForm.holdoutPercent} onChange={(e) => setSettingsForm({ ...settingsForm, holdoutPercent: Number(e.target.value) })} className={`${field} mt-1`} /></label>
              <label className="text-sm">أقل فرصة لدخول المسودة<input type="number" value={settingsForm.autoMinScore} onChange={(e) => setSettingsForm({ ...settingsForm, autoMinScore: Number(e.target.value) })} className={`${field} mt-1`} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!settingsForm.autoRulesEnabled} onChange={(e) => setSettingsForm({ ...settingsForm, autoRulesEnabled: e.target.checked })} />
              جهزي مسودة؟ تشوفيها قبل الإرسال
            </label>
            <button type="button" onClick={saveSettings} className={primaryBtn}>احفظي</button>
            {settings.autoRulesEnabled && (
              <button
                type="button"
                className="block text-sm font-bold text-[#047857]"
                onClick={() => {
                  const next = {};
                  ranked.filter((j) => j.score >= settings.autoMinScore).forEach((j) => { next[j.phoneKey] = true; });
                  setSelected(next);
                  setTab('who');
                  setAdvancedOpen(false);
                  toast.info('جهزت المسودة — ما بتنبعت إلا لما تضغطي «ابعتي هسا»');
                }}
              >
                جهزي مسودة هسا
              </button>
            )}
          </div>
        )}

        </div>
      </div>
    </div>
  );
}

function ResultsPanel({ campaigns, messages, appointments, journeys, offers }) {
  if (!campaigns.length) {
    return (
      <div className={`${card} p-8 text-center text-[13px] text-[#64748B]`}>
        ما في نتائج بعد، ابعتي أول حملة.
      </div>
    );
  }
  const resultStats = [
    { key: 'sent', label: 'بعتنا لـ', accent: '#059669' },
    { key: 'delivered', label: 'وصلت', accent: '#059669' },
    { key: 'replied', label: 'ردّوا', accent: '#B45309' },
    { key: 'bookings', label: 'حجزوا', accent: '#059669' },
  ];
  return (
    <div className="space-y-4">
      {campaigns.map((c) => {
        const campMsgs = messages.filter((x) => x.campaignId === c.id);
        const m = campaignMetrics(c, campMsgs, appointments, journeys, offers.find((o) => o.id === c.offerId));
        const cameBack = Math.min(10, Math.max(0, Math.round(Number(m.incrementalRate || 0) / 10)));
        const replied = campMsgs.filter((x) => x.replied).length;
        const values = { sent: m.sent, delivered: m.delivered, replied, bookings: m.bookings };
        return (
          <article key={c.id} className={`${card} p-4`}>
            <div>
              <h3 className="text-[16px] font-bold text-[#0F172A]">{c.name}</h3>
              <section className="mt-4 grid grid-cols-4 gap-2">
                {resultStats.map((k) => (
                  <div key={k.key} className="rounded-2xl bg-[#F0FDF9] px-2.5 py-2.5">
                    <p className="flex items-center gap-1 whitespace-nowrap text-[10.5px] font-bold text-[#64748B]">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />
                      {k.label}
                    </p>
                    <p className="mt-1.5 text-[20px] font-extrabold tabular-nums leading-none">{values[k.key] ?? 0}</p>
                  </div>
                ))}
              </section>
              <p className="mt-4 text-[13px] text-[#334155]">
                من كل 10 بعتنالهم، رجعوا <span className="font-bold tabular-nums">{cameBack}</span> بسبب الرسائل.
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default Winback;
