import React from 'react';
import { Ticket } from 'lucide-react';
import ImageUpload from '../ImageUpload';

const field = 'min-w-0 rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3 py-2 text-[13px] outline-none focus:border-[#059669]';
const primary = 'whitespace-nowrap rounded-full bg-[#059669] px-4 py-2 text-[12.5px] font-extrabold text-white transition hover:bg-[#047857] disabled:opacity-60';
const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]';
const chipGold = 'rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]';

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
  <section className="rounded-3xl border border-[#E7F5EE] bg-white p-3.5 shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[15px] font-extrabold">عرض جديد</h2>
      <span className="rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]">بيفتح لما يكتمل العدد</span>
    </div>

    <form onSubmit={onSubmit} className="mt-2.5 flex items-start gap-2">
      <ImageUpload compact value={draft.image} onChange={(image) => setDraft({ ...draft, image })} label="صورة العرض" />
      <div className="min-w-0 flex-1 space-y-2">
        <input
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          placeholder="اسم العرض"
          className={`w-full ${field}`}
        />
        <div className="flex flex-wrap items-center gap-2">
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
            type="number" min="0" value={draft.value}
            onChange={(e) => setDraft({ ...draft, value: e.target.value })}
            className={`w-20 ${field}`} aria-label="قيمة الخصم"
          />
          <label className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#64748B]">
            المدة (أيام)
            <input
              type="number" min="1" value={draft.days ?? 3}
              onChange={(e) => setDraft({ ...draft, days: e.target.value })}
              className={`w-[4.5rem] ${field}`} aria-label="مدة العرض بالأيام"
            />
          </label>
          <label className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#64748B]">
            العدد
            <input
              type="number" min="2" value={draft.goal}
              onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
              className={`w-[4.5rem] ${field}`} aria-label="عدد الموافقات"
            />
          </label>
          <button type="submit" disabled={saving} className={`${primary} ms-auto`}>
            {saving ? 'عم بينحفظ...' : 'اعمل العرض'}
          </button>
        </div>
      </div>
    </form>

    {groupOffers.length > 0 && (
      <ul className="mt-3 space-y-2 border-t border-[#E7F5EE] pt-3">
        {groupOffers.map((o) => {
          const count = Number(o.acceptsCount ?? Object.keys(o.accepts || {}).length) || 0;
          const goal = Number(o.goal) || 10;
          const open = count >= goal;
          const label = o.discountType === 'percent' ? `${o.value}%` : o.value;
          return (
            <li key={o.id} className="flex items-center gap-2.5 rounded-2xl bg-[#F0FDF9] p-2 text-[13px]">
              {o.image && <img src={o.image} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{o.title}</span>
                <span className="text-[11px] text-[#64748B]">{label} · {count}/{goal}{o.expiresAt ? ` · بينتهي ${new Date(o.expiresAt).toLocaleDateString('ar')}` : ''}</span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#D1FAE5]">
                  <span className="block h-full rounded-full bg-[#059669]" style={{ width: `${Math.min(100, (count / goal) * 100)}%` }} />
                </span>
              </span>
              <span className={open ? chipMint : chipGold}>{open ? 'فتح' : 'ناطر'}</span>
              <button type="button" onClick={() => onCopy(o.id)} className="shrink-0 whitespace-nowrap rounded-full bg-[#059669] px-3 py-1.5 text-[11px] font-bold text-white">انسخ الرابط</button>
              <button type="button" onClick={() => onDelete(o.id)} className="shrink-0 whitespace-nowrap rounded-full border border-[#FECACA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#B91C1C]">احذف</button>
            </li>
          );
        })}
      </ul>
    )}

    <h3 className="mb-2 mt-4 flex items-center gap-2 text-[14px] font-extrabold">
      <Ticket size={16} className="text-[#059669]" />
      عروض وكوبونات
    </h3>
    {offers.length === 0
      ? <p className="rounded-2xl bg-[#F0FDF9] px-3 py-2.5 text-[12.5px] text-[#64748B]">ما في عروض بعد. بينعملوا من زباين غابوا.</p>
      : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {offers.map((o) => {
            const amount = o.discountType === 'percent' ? `${o.value}%` : o.value;
            return (
              <li key={o.id} className="flex items-center justify-between gap-2 rounded-2xl bg-[#F0FDF9] px-3 py-2.5 text-[13px]">
                <span className="min-w-0 truncate font-bold">{o.title || 'عرض'}</span>
                <span className={`shrink-0 ${o.adminApproved ? chipMint : chipGold}`}>
                  {o.adminApproved ? `${amount} موافق عليه` : `${amount} ناطر موافقة`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
  </section>
);

export default GroupOffersSection;
