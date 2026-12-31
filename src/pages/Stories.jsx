import React, { useEffect, useState } from 'react';
import { ref, onValue, push, set, remove } from 'firebase/database';
import { toast, ToastContainer } from 'react-toastify';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import ImageUpload from '../components/ImageUpload';

const DAY = 24 * 60 * 60 * 1000;
const card = 'rounded-3xl border border-[#E7F5EE] bg-white shadow-[0_2px_12px_rgba(5,150,105,0.06)]';

export default function Stories({ embedded = false }) {
  const { clinicPath } = useClinic();
  const [stories, setStories] = useState([]);
  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  const [discount, setDiscount] = useState('');
  useEffect(() => {
    if (!clinicPath) return undefined;
    return onValue(ref(database, clinicPath('stories')), (s) => setStories(
      s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v }))
        .filter((x) => x.createdAt > Date.now() - DAY).sort((a, b) => b.createdAt - a.createdAt) : [],
    ));
  }, [clinicPath]);
  const add = async () => {
    if (!text.trim() && !image) return toast.error('اكتب نص أو ضيف صورة');
    const now = Date.now();
    const discountPercent = Math.min(100, Math.max(0, Number(discount) || 0));
    await set(push(ref(database, clinicPath('stories'))), {
      text: text.trim(), image, createdAt: now, expiresAt: now + DAY,
      ...(discountPercent > 0 ? { discountPercent } : {}),
    });
    setText(''); setImage(''); setDiscount(''); toast.success('اننشرت الستوري، بتضل ٢٤ ساعة');
  };
  return (
    <div dir="rtl" className={`${embedded ? '' : 'mx-auto max-w-3xl'} space-y-3 text-[#0F172A]`}>
      {!embedded && <ToastContainer position="top-left" rtl />}
      <section className={`${card} p-3.5`}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold">ستوري المحل</h2>
          <span className="rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]">
            {stories.length ? `${stories.length} شغالة` : '٢٤ ساعة وبتختفي'}
          </span>
        </div>
        <div className="flex items-start gap-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="شو بدك تقول للزباين؟" rows={2}
            className="min-w-0 flex-1 resize-none rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3 py-2.5 text-[13px] outline-none focus:border-[#059669]" />
          <ImageUpload compact value={image} onChange={setImage} label="صورة الستوري" />
        </div>
        <label className="mt-2 flex items-center gap-2 text-[12.5px] font-bold text-[#475569]">
          خصم % (اختياري)
          <input type="number" min="0" max="100" value={discount} onChange={(e) => setDiscount(e.target.value)}
            placeholder="مثال 30" aria-label="نسبة خصم الستوري"
            className="w-24 rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3 py-2 text-[13px] outline-none focus:border-[#059669]" />
        </label>
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={add}
            className="rounded-full bg-[#059669] px-5 py-2 text-[12.5px] font-extrabold text-white transition hover:bg-[#047857]">
            انشر الستوري
          </button>
        </div>
        {stories.length > 0 && (
          <ul className="mt-3 grid gap-2 border-t border-[#E7F5EE] pt-3 sm:grid-cols-2">
            {stories.map((s) => (
              <li key={s.id} className="flex items-center gap-2.5 rounded-2xl bg-[#F0FDF9] p-2">
                {s.image
                  ? <img src={s.image} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                  : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[15px]">💬</span>}
                <p className="min-w-0 flex-1 truncate text-[12.5px] font-bold">{s.text || 'ستوري صورة'}{s.discountPercent ? ` · خصم ${s.discountPercent}%` : ''}</p>
                <button type="button" onClick={() => remove(ref(database, clinicPath(`stories/${s.id}`)))}
                  className="shrink-0 rounded-full border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#B91C1C]">احذف</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
