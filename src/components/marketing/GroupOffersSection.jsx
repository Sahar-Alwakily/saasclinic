import React from 'react';
import { Ticket } from 'lucide-react';

const field = 'rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#059669]';
const primary = 'whitespace-nowrap rounded-full bg-[#059669] px-4 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-60';
const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]';
const chipGold = 'rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-bold text-[#B45309]';

const GroupOffersSection = ({
  draft,
  setDraft,
  onSubmit,
  saving,
  groupOffers,
  offers,
  onCopy,
  onDelete,
}) => (
  <section className="rounded-3xl border border-[#E7F5EE] bg-white p-4 shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
    <h2 className="text-[15px] font-bold">عروض بتفتح لما يكتمل العدد</h2>
    <p className="mt-1 text-[12px] text-[#64748B]">العرض بيضل مسكر حتى يكتمل عدد الزبونات (10 عادة).</p>
    <form onSubmit={onSubmit} className="mb-5 mt-4 grid grid-cols-2 gap-2 lg:grid-cols-6">
      <input
        value={draft.title}
        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        placeholder="اسم العرض"
        className={`lg:col-span-2 ${field}`}
      />
      <select
        value={draft.discountType}
        onChange={(e) => setDraft({ ...draft, discountType: e.target.value })}
        className={field}
        aria-label="نوع الخصم"
      >
        <option value="percent">نسبة %</option>
        <option value="fixed">مبلغ ثابت</option>
      </select>
      <input
        type="number"
        min="0"
        value={draft.value}
        onChange={(e) => setDraft({ ...draft, value: e.target.value })}
        className={field}
        aria-label="قيمة الخصم"
      />
      <input
        type="number"
        min="2"
        value={draft.goal}
        onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
        className={field}
        aria-label="عدد الموافقات"
      />
      <button type="submit" disabled={saving} className={primary}>
        {saving ? 'عم بينحفظ...' : 'اعملي العرض'}
      </button>
    </form>

    {groupOffers.length === 0 && <p className="mb-4 text-[12.5px] text-[#94A3B8]">ما في عروض جماعية بعد.</p>}
    <ul className="mb-5 space-y-2">
      {groupOffers.map((o) => {
        const count = Object.keys(o.accepts || {}).length;
        const goal = Number(o.goal) || 10;
        const open = count >= goal;
        const label = o.discountType === 'percent' ? `${o.value}%` : o.value;
        return (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F0FDF9] px-3.5 py-3 text-[13px]">
            <span>
              <span className="block font-bold">{o.title}</span>
              <span className="text-[11px] text-[#64748B]">{label} · {count}/{goal}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className={open ? chipMint : chipGold}>{open ? 'فتح' : 'ناطر موافقات'}</span>
              <button type="button" onClick={() => onCopy(o.id)} className="whitespace-nowrap rounded-full bg-[#059669] px-3 py-1.5 text-[11px] font-bold text-white">انسخي الرابط</button>
              <button type="button" onClick={() => onDelete(o.id)} className="whitespace-nowrap rounded-full border border-[#FECACA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#B91C1C]">احذفي</button>
            </span>
          </li>
        );
      })}
    </ul>

    <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold">
      <Ticket size={16} className="text-[#059669]" />
      عروض وكوبونات
    </h3>
    {offers.length === 0 && <p className="text-[12.5px] text-[#94A3B8]">ما في عروض بعد. بينعملوا من زبونات غابوا.</p>}
    <ul className="space-y-2">
      {offers.map((o) => {
        const amount = o.discountType === 'percent' ? `${o.value}%` : o.value;
        return (
          <li key={o.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F0FDF9] px-3.5 py-3 text-[13px]">
            <span className="font-bold">{o.title || 'عرض'}</span>
            <span className={o.adminApproved ? chipMint : chipGold}>
              {o.adminApproved ? `${amount} موافق عليه` : `${amount} ناطر موافقة`}
            </span>
          </li>
        );
      })}
    </ul>
  </section>
);

export default GroupOffersSection;