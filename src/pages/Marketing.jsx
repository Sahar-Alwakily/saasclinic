import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue, push, set, remove } from 'firebase/database';
import { toast, ToastContainer } from 'react-toastify';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import OverviewCards from '../components/marketing/OverviewCards';
import GroupOffersSection from '../components/marketing/GroupOffersSection';
import ImageUpload from '../components/ImageUpload';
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
  const [draft, setDraft] = useState({ title: '', discountType: 'percent', value: 15, goal: 10, image: '' });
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
      await set(node, {
        title,
        discountType: draft.discountType,
        value: Number(draft.value) || 0,
        goal,
        image: draft.image || '',
        createdAt: Date.now(),
      });
      setDraft({ title: '', discountType: 'percent', value: 15, goal: 10, image: '' });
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
    <div className="mx-auto max-w-[1360px] space-y-5 text-[#0F172A]" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-bold text-[#047857]">عروض {groupOffers.length + offers.length}</span>
        <span className="rounded-full bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#64748B]">حملات {campaigns.length}</span>
      </header>

      <OverviewCards campaigns={campaigns.length} blog={blog.length} orders={orders.length} />

      <section className={`${card} p-4`}>
        <h2 className="text-[15px] font-bold">صورة العرض</h2>
        <p className="mb-3 mt-1 text-[12px] text-[#64748B]">بتظهر مع العرض بالموقع العام. ارفعها من تلفونك.</p>
        <ImageUpload value={draft.image} onChange={(image) => setDraft({ ...draft, image })} label="صورة العرض" />
      </section>

      <Stories />

      <GroupOffersSection
        draft={draft}
        setDraft={setDraft}
        onSubmit={createGroupOffer}
        saving={saving}
        groupOffers={groupOffers}
        offers={offers}
        onCopy={copyLink}
        onDelete={(id) => remove(ref(database, clinicPath(`groupOffers/${id}`)))}
      />

      <section className={`${card} p-4`}>
        <h2 className="text-[15px] font-bold">نتائج الحملات</h2>
        <p className="mt-1 text-[12px] text-[#64748B]">ملخص رسائل كل حملة لزباين غابوا.</p>
        {campaigns.length === 0 && <p className="mt-6 text-center text-[12.5px] text-[#94A3B8]">ما في حملات بعد.</p>}
        <ul className="mt-4 space-y-2">
          {campaigns.map((c) => {
            const rows = messages.filter((x) => x.campaignId === c.id);
            const failed = rows.filter((x) => x.status === 'failed').length;
            return (
              <li key={c.id} className="rounded-2xl bg-[#F0FDF9] px-3.5 py-3">
                <p className="font-bold">{c.name || 'حملة'}</p>
                <div className="mt-2 flex flex-wrap gap-2">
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