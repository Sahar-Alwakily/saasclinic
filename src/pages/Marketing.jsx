import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue, push, set, remove, update } from 'firebase/database';
import { toast, ToastContainer } from 'react-toastify';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import OverviewCards from '../components/marketing/OverviewCards';
import GroupOffersSection from '../components/marketing/GroupOffersSection';
import Stories from './Stories';

const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]';
const chipRose = 'rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-bold text-[#B91C1C]';
const chipSky = chipMint;
const card = 'rounded-3xl border border-[#E7F5EE] bg-white shadow-[0_2px_12px_rgba(5,150,105,0.06)]';

const Marketing = () => {
  const { clinicPath, clinicId } = useClinic();
  const [campaigns, setCampaigns] = useState([]);
  const [messages, setMessages] = useState([]);
  const [offers, setOffers] = useState([]);
  const [blog, setBlog] = useState([]);
  const [orders, setOrders] = useState([]);
  const [groupOffers, setGroupOffers] = useState([]);
  const [draft, setDraft] = useState({ title: '', discountType: 'percent', value: 15, goal: 10, days: 3, image: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!clinicPath) return undefined;
    const u = [
      onValue(ref(database, clinicPath('winbackCampaigns')), (s) => setCampaigns(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
      onValue(ref(database, clinicPath('winbackMessages')), (s) => setMessages(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
      onValue(ref(database, clinicPath('winbackOffers')), (s) => setOffers(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
      onValue(ref(database, clinicPath('blog')), (s) => setBlog(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
      onValue(ref(database, clinicPath('orders')), (s) => setOrders(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
      onValue(ref(database, clinicPath('groupOffers')), (s) => setGroupOffers(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
    ];
    return () => u.forEach((fn) => fn());
  }, [clinicPath]);

  const failedTotal = useMemo(() => messages.filter((x) => x.status === 'failed').length, [messages]);

  const createGroupOffer = async (e) => {
    e.preventDefault();
    const title = draft.title.trim();
    const goal = Math.max(2, Number(draft.goal) || 10);
    if (!title) return toast.error('اكتب اسم العرض');
    if (!clinicPath) return;
    setSaving(true);
    try {
      const node = push(ref(database, clinicPath('groupOffers')));
      const offer = {
        title,
        discountType: draft.discountType,
        value: Number(draft.value) || 0,
        goal,
        acceptsCount: 0,
        image: draft.image || '',
        createdAt: Date.now(),
        expiresAt: Date.now() + Math.max(1, Number(draft.days) || 3) * 24 * 60 * 60 * 1000,
      };
      await set(node, offer);
      // فهرس عام حتى يظهر العرض ببانر الرئيسية بالموقع العام
      await update(ref(database, `public/clinicsIndex/${clinicId}/groupOfferIds`), { [node.key]: true }).catch(() => null);
      await update(ref(database, clinicPath('info/groupOfferIds')), { [node.key]: true }).catch(() => null);
      // يظهر فورًا بالقائمة والعدد؛ المستمع بيبدّل القائمة بنسخة قاعدة البيانات
      setGroupOffers((rows) => (rows.some((row) => row.id === node.key)
        ? rows
        : [...rows, { id: node.key, ...offer }]));
      setDraft({ title: '', discountType: 'percent', value: 15, goal: 10, days: 3, image: '' });
      toast.success('انعمل العرض، ناطر موافقات');
    } catch {
      toast.error('ما انحفظ العرض، جرّب كمان');
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async (id) => {
    const url = `${window.location.origin}/group/${clinicId}/${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('انسخ الرابط');
    } catch {
      toast.info(url);
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] space-y-3 text-[#0F172A]" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center justify-between gap-2 rounded-3xl border border-[#E7F5EE] bg-[#ECFDF5] px-4 py-3">
        <h1 className="text-[16px] font-extrabold">عروض للزباين</h1>
        <span className="flex gap-2">
          <span className="rounded-full bg-white px-3 py-1 text-[11.5px] font-bold text-[#047857]">عروض {groupOffers.length + offers.length}</span>
          <span className="rounded-full bg-white px-3 py-1 text-[11.5px] font-bold text-[#64748B]">حملات {campaigns.length}</span>
        </span>
      </header>

      <OverviewCards campaigns={campaigns.length} blog={blog.length} orders={orders.length} />

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <GroupOffersSection
          draft={draft}
          setDraft={setDraft}
          onSubmit={createGroupOffer}
          saving={saving}
          groupOffers={groupOffers}
          offers={offers}
          onCopy={copyLink}
          onDelete={async (id) => {
            await remove(ref(database, clinicPath(`groupOffers/${id}`)));
            await remove(ref(database, `public/clinicsIndex/${clinicId}/groupOfferIds/${id}`)).catch(() => null);
            await remove(ref(database, clinicPath(`info/groupOfferIds/${id}`))).catch(() => null);
            setGroupOffers((rows) => rows.filter((row) => row.id !== id));
          }}
        />
        <Stories embedded />
      </div>

      <section className={`${card} p-3.5`}>
        <div className="flex items-center justify-between gap-2"><h2 className="text-[15px] font-extrabold">نتائج الحملات</h2><span className="text-[11.5px] text-[#64748B]">رسائل زباين غابوا</span></div>
        {campaigns.length === 0 && <p className="mt-2.5 rounded-2xl bg-[#F0FDF9] px-3 py-2.5 text-[12.5px] text-[#64748B]">ما في حملات بعد.</p>}
        <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => {
            const rows = messages.filter((x) => x.campaignId === c.id);
            const failed = rows.filter((x) => x.status === 'failed').length;
            return (
              <li key={c.id} className="rounded-2xl bg-[#F0FDF9] px-3 py-2.5">
                <p className="font-bold">{c.name || 'حملة'}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className={chipSky}>رسائل {rows.length}</span>
                  <span className={chipRose}>فشل {failed}</span>
                </div>
              </li>
            );
          })}
        </ul>
        {campaigns.length > 0 && failedTotal > 0 && (
          <p className="mt-3 text-[11px] text-[#94A3B8]">كل الرسائل اللي فشلت: {failedTotal}</p>
        )}
      </section>
    </div>
  );
};

export default Marketing;