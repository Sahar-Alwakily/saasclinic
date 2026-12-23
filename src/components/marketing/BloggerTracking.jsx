import React, { useState } from 'react';
import { MousePointerClick, ShoppingCart, Ticket, Users } from 'lucide-react';
import { toast } from 'react-toastify';

const MOCK_BLOGGERS = [
  { id: 'b1', name: 'أحمد الخطيب', code: 'BLOGGER_AHMED_20', visits: 1284, purchases: 46, status: 'active' },
  { id: 'b2', name: 'ليلى منصور', code: 'BLOGGER_LAYLA_15', visits: 860, purchases: 31, status: 'active' },
  { id: 'b3', name: 'سارة نعيم', code: 'NOOR_SARA_10', visits: 412, purchases: 9, status: 'active' },
  { id: 'b4', name: 'كريم حداد', code: 'KARIM_25', visits: 205, purchases: 4, status: 'expired' },
  { id: 'b5', name: 'هدى عودة', code: 'HUDA_CLINIC_12', visits: 637, purchases: 22, status: 'active' },
];

const field = 'rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#059669]';
const primary = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3.5 py-2 text-[12px] font-bold text-white transition hover:bg-[#047857]';
const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]';
const chipRose = 'rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-bold text-[#B91C1C]';

function couponCode(name) {
  const first = (name.trim().split(/\s+/)[0] || 'BLOG').replace(/\s+/g, '');
  return `BLOGGER_${first}_10`.toUpperCase();
}

const BloggerTracking = () => {
  const [rows, setRows] = useState(MOCK_BLOGGERS);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', code: '' });

  const addBlogger = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return toast.error('اكتبي اسمها');
    const code = (form.code.trim() || couponCode(name)).toUpperCase().replace(/\s+/g, '_');
    setRows((prev) => [{ id: `local-${Date.now()}`, name, code, visits: 0, purchases: 0, status: 'active' }, ...prev]);
    setForm({ name: '', code: '' });
    setOpen(false);
    toast.success('انضاف الكوبون للمثال');
  };

  return (
    <section className="rounded-3xl border border-[#E7F5EE] bg-white p-4 shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
            <Users size={18} className="text-[#059669]" />
            كوبونات الشركاء
            <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">مثال بس · أرقام مو حقيقية</span>
          </h2>
          <p className="mt-1 text-[12px] text-[#64748B]">مين إجت من رابط الشريكة ومين اشترت. الأرقام هون مثال بس.</p>
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className={primary}>
          <Ticket size={16} />
          + كوبون شريكة
        </button>
      </div>

      {open && (
        <form onSubmit={addBlogger} className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="اسم الشريكة"
            className={field}
          />
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="كود الخصم"
            dir="ltr"
            className={field}
          />
          <button type="submit" className="whitespace-nowrap rounded-full bg-[#059669] px-4 py-2.5 text-[12.5px] font-bold text-white">ضيفي</button>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#E7F5EE]">
        <table className="w-full text-[12.5px] sm:text-[13px]">
          <thead className="bg-[#F0FDF9] text-[11px] font-bold text-[#64748B]">
            <tr>
              <th className="p-2.5 text-right sm:p-3">الشريكة</th>
              <th className="hidden p-3 text-right sm:table-cell">كود الخصم</th>
              <th className="p-2.5 text-right sm:p-3">
                <span className="inline-flex items-center gap-1"><MousePointerClick size={14} /> إجوا</span>
              </th>
              <th className="p-2.5 text-right sm:p-3">
                <span className="inline-flex items-center gap-1"><ShoppingCart size={14} /> اشتروا</span>
              </th>
              <th className="p-2.5 text-right sm:p-3">الحالة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7F5EE]">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="p-2.5 font-bold sm:p-3">{row.name}</td>
                <td className="hidden p-3 sm:table-cell"><span className="font-mono text-[11px]" dir="ltr">{row.code}</span></td>
                <td className="p-2.5 tabular-nums sm:p-3">{row.visits.toLocaleString('en')}</td>
                <td className="p-2.5 tabular-nums sm:p-3">{row.purchases.toLocaleString('en')}</td>
                <td className="p-2.5 sm:p-3">
                  <span className={row.status === 'active' ? chipMint : chipRose}>
                    {row.status === 'active' ? 'شغال' : 'خلص'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default BloggerTracking;