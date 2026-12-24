import React, { useEffect, useState } from 'react';
import { ref, onValue, push, set, remove } from 'firebase/database';
import { toast, ToastContainer } from 'react-toastify';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import ImageUpload from '../components/ImageUpload';

const DAY = 24 * 60 * 60 * 1000;
export default function Stories() {
  const { clinicPath } = useClinic();
  const [stories, setStories] = useState([]);
  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  useEffect(() => {
    if (!clinicPath) return undefined;
    return onValue(ref(database, clinicPath('stories')), (s) => setStories(
      s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v }))
        .filter((x) => x.createdAt > Date.now() - DAY).sort((a, b) => b.createdAt - a.createdAt) : [],
    ));
  }, [clinicPath]);
  const add = async () => {
    if (!text.trim() && !image) return toast.error('اكتب نص أو ضيف صورة');
    await set(push(ref(database, clinicPath('stories'))), { text: text.trim(), image, createdAt: Date.now() });
    setText(''); setImage(''); toast.success('اننشرت الستوري، بتضل ٢٤ ساعة');
  };
  return (
    <div dir="rtl" className="mx-auto max-w-2xl space-y-4 text-[#0F172A]">
      <ToastContainer position="top-left" rtl />
      <h1 className="text-xl font-extrabold">ستوري المحل</h1>
      <p className="text-sm text-[#64748B]">بتظهر بالموقع العام وبتختفي بعد ٢٤ ساعة</p>
      <section className="space-y-3 rounded-3xl border border-[#E7F5EE] bg-white p-5 shadow-sm">
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="شو بدك تقول للزباين؟"
          className="w-full rounded-2xl border border-[#C9EEE0] px-4 py-3" rows={3} />
        <ImageUpload value={image} onChange={setImage} label="صورة الستوري" />
        <button type="button" onClick={add} className="w-full rounded-2xl bg-[#059669] py-3 font-extrabold text-white">انشر الستوري</button>
      </section>
      {stories.map((s) => (
        <div key={s.id} className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-sm">
          {s.image && <img src={s.image} alt="" className="h-16 w-16 rounded-2xl object-cover" />}
          <p className="flex-1 font-bold">{s.text || 'ستوري صورة'}</p>
          <button type="button" onClick={() => remove(ref(database, clinicPath(`stories/${s.id}`)))}
            className="rounded-full bg-[#FEF2F2] px-3 py-1.5 text-sm font-bold text-[#B91C1C]">احذف</button>
        </div>
      ))}
      {!stories.length && <p className="rounded-3xl bg-white p-6 text-center">ما في ستوري شغالة هسا</p>}
    </div>
  );
}
